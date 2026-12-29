import path from 'node:path';
import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { isAccountMockRecordingPath, mockRecordingPath, updateMockRecordingPath } from '../../shared/mockPreparationStorage.js';
import { User } from '../auth/user.entity.js';
import { readMockRecordingContexts } from '../mock-tests/mockRecordingLibrary.js';
import { findPracticeRecordingQuestion } from '../question-bank/questionBank.model.js';
import { ensureMediaTables } from './media.model.js';
import { isAccountPracticeRecordingPath, isLegacyPracticeRecordingPath, practiceRecordingPath, updatePracticeRecordingPath } from './practiceRecordingPaths.js';
import { ensureUserPracticeFolder, installRecordingMove, isRecordingStorageMove, removeMovedRecording } from './voiceStorage.service.js';

const eligible = "purpose = 'user_recording' AND storage_provider = 'local' AND trashed_at IS NULL AND purge_started_at IS NULL AND learning_reset_id = 0";
const assetFields = `id, asset_key AS assetKey, file_url AS url, owner_user_id AS ownerId,
  COALESCE(recording_origin_owner_id, owner_user_id) AS originalOwnerId, byte_size AS byteSize,
  storage_path AS storagePath, recording_move_path AS movePath`;

let migration;
let retry;
let stopped = false;

export function startPracticeRecordingMigration(attempt = 1) {
  if (stopped || migration) return;
  migration = migratePracticeRecordings().then(({ deferred }) => deferred > 0).catch((error) => {
    console.error('[User recordings] Storage migration could not finish:', error.code || error.name);
    return true;
  }).then((needsRetry) => {
    if (!stopped) {
      const retrySoon = needsRetry && attempt < 3;
      retry = setTimeout(() => startPracticeRecordingMigration(retrySoon ? attempt + 1 : 1), retrySoon ? 30_000 : 86_400_000);
      retry.unref();
    }
  }).finally(() => { migration = undefined; });
}

export async function stopPracticeRecordingMigration() {
  stopped = true;
  clearTimeout(retry);
  await migration;
}

async function finishMove(source, record) {
  const readLocked = async (manager) => {
    const [row] = await manager.query(`SELECT ${assetFields} FROM media_assets WHERE id = ? AND ${eligible} FOR UPDATE`, [record.id]);
    return row?.ownerId === record.ownerId && row?.movePath ? row : null;
  };
  await source.transaction(async (manager) => {
    const row = await readLocked(manager);
    if (!row || !isRecordingStorageMove(row.storagePath, row.movePath, row.assetKey)) return;
    if (await installRecordingMove(row.assetKey, row.storagePath, row.movePath, row.byteSize)) {
      await manager.query('UPDATE media_assets SET storage_path = ?, original_name = ?, recording_move_path = ? WHERE id = ?',
        [row.movePath, path.posix.basename(row.movePath), row.storagePath, row.id]);
    }
  });
  // Keep both paths registered until the new path has committed, including during an interrupted move or a learning reset.
  return source.transaction(async (manager) => {
    const row = await readLocked(manager);
    if (!row || !isRecordingStorageMove(row.movePath, row.storagePath, row.assetKey)) return null;
    if (!await removeMovedRecording(row.assetKey, row.storagePath, row.movePath)) return null;
    await manager.query('UPDATE media_assets SET recording_move_path = NULL WHERE id = ?', [row.id]);
    return row.storagePath;
  });
}

async function legacyRecordingReferences(rows) {
  const urls = rows.filter(({ storagePath, assetKey }) => isLegacyPracticeRecordingPath(storagePath, assetKey)).map(({ url }) => url);
  if (!urls.length) return { practice: [], mocks: [] };
  const [practice, mocks] = await Promise.all([
    readWithSchemaRecovery(async () => (await getDataSource('aiEval')).query(
      `SELECT user_id AS ownerId, recording_url AS url, track, skill, task_slug AS taskSlug,
        source_ref_id AS questionCode, created_at AS recordedAt FROM ai_evaluations
        WHERE source_type = 'practice' AND learning_reset_id = 0 AND recording_url IN (${urls.map(() => '?').join(',')})`, urls),
    () => ensureTables('aiEval', ['ai_evaluations'])),
    readMockRecordingContexts(urls),
  ]);
  return { practice, mocks };
}

async function findDestination(row, owner, references) {
  const { storagePath, assetKey, originalOwnerId } = row;
  const grouped = updatePracticeRecordingPath(storagePath, assetKey, owner) ?? updateMockRecordingPath(storagePath, assetKey, owner);
  if (grouped) return grouped;
  if (!references || !isLegacyPracticeRecordingPath(storagePath, assetKey)) return null;
  const practice = references.practice.filter((ref) => ref.url === row.url && Number(ref.ownerId) === Number(row.ownerId));
  const mocks = references.mocks.filter((ref) => ref.recordingUrl === row.url && Number(ref.userId) === Number(row.ownerId));
  const extension = path.posix.extname(storagePath).slice(1).toLowerCase();
  if (!practice.length && !mocks.length) {
    const [root, track, skill, taskSlug, month, , ...extra] = storagePath.split('/');
    if (root !== 'voice-attempts' || !/^\d{4}-\d{2}$/.test(month) || extra.length) return null;
    return practiceRecordingPath({ owner, track, skill, taskSlug, originalOwnerId,
      question: { title: 'Unlinked recording' } }, assetKey, extension);
  }
  if (practice.length + mocks.length !== 1) return null;
  if (practice.length) {
    const reference = practice[0];
    const question = await findPracticeRecordingQuestion(reference) ?? { questionCode: reference.questionCode };
    return practiceRecordingPath({ ...reference, owner, question, originalOwnerId }, assetKey, extension);
  }
  const mock = mocks[0];
  const question = parseJsonColumn(mock.question);
  return question && mockRecordingPath({ owner, exam: mock, attemptId: mock.attemptId, ordinal: Number(mock.ordinal), question },
    assetKey, extension, originalOwnerId);
}

export async function migratePracticeRecordings() {
  await ensureUserPracticeFolder();
  await ensureMediaTables();
  const [media, auth] = await Promise.all([getDataSource('media'), getDataSource('auth')]);
  const summary = { moved: 0, unlinked: 0, deferred: 0 };
  let cursor = 0;
  for (;;) {
    const rows = await media.query(`SELECT ${assetFields} FROM media_assets WHERE id > ? AND ${eligible}
      AND storage_path IS NOT NULL AND owner_user_id IS NOT NULL AND (recording_move_path IS NOT NULL OR
        LOCATE(CONCAT('__recording_', SUBSTRING_INDEX(asset_key, '_', -1), '.'), SUBSTRING_INDEX(storage_path, '/', -1)) = 0)
      ORDER BY id LIMIT 100`, [cursor]);
    if (!rows.length) break;
    cursor = rows.at(-1).id;
    const newMoves = rows.filter((row) => !row.movePath && row.url === `/api/media/voice/${row.assetKey}` &&
      row.assetKey.startsWith(`voice_${row.originalOwnerId}_`));
    const ids = [...new Set(newMoves.map(({ ownerId }) => ownerId))];
    const [references, accounts] = await Promise.all([
      legacyRecordingReferences(newMoves).catch(() => null),
      ids.length ? readWithSchemaRecovery(() => auth.getRepository(User).createQueryBuilder('u')
        .select(['u.id', 'u.name', 'u.email', 'u.accountNumberKey'])
        .where('u.id IN (:...ids) AND u.deletedAt IS NULL', { ids }).getMany(), () => ensureTables('auth', ['users'])) : [],
    ]);
    const users = new Map(accounts.map((user) => [Number(user.id), user]));

    for (const row of rows) {
      try {
        if (!row.movePath) {
          const owner = users.get(Number(row.ownerId));
          const destination = owner && newMoves.includes(row) && await findDestination(row, owner, references);
          if (!isRecordingStorageMove(row.storagePath, destination, row.assetKey)) {
            if (!references && isLegacyPracticeRecordingPath(row.storagePath, row.assetKey)) summary.deferred += 1;
            else summary.unlinked += 1;
            continue;
          }
          await media.query(`UPDATE media_assets SET recording_move_path = ?
            WHERE id = ? AND owner_user_id = ? AND BINARY storage_path = ? AND recording_move_path IS NULL AND ${eligible}`,
          [destination, row.id, row.ownerId, row.storagePath]);
        }
        const destination = await finishMove(media, row);
        if (isAccountPracticeRecordingPath(destination, row.assetKey) || isAccountMockRecordingPath(destination, row.assetKey)) summary.moved += 1;
        else summary.deferred += 1;
      } catch {
        // Keep registered paths and files in place when provenance or storage cannot be verified.
        summary.deferred += 1;
      }
    }
  }
  if (Object.values(summary).some(Boolean)) console.log('[User recordings] Storage migration:', summary);
  return summary;
}
