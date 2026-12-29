import path from 'node:path';
import { getDataSource } from '../../config/database.js';
import { User } from '../auth/user.entity.js';
import { findPracticeRecordingQuestion } from '../question-bank/questionBank.model.js';
import { ensureMediaTables } from './media.model.js';
import { isLegacyPracticeRecordingPath, isPracticeRecordingPath, practiceRecordingPath } from './practiceRecordingPaths.js';
import { ensureUserPracticeFolder, installPracticeRecordingMove, removeMovedPracticeRecording } from './voiceStorage.service.js';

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
    console.error('[Practice recordings] Storage migration could not finish:', error.code || error.name);
    return true;
  }).then((needsRetry) => {
    if (needsRetry && !stopped && attempt < 3) {
      retry = setTimeout(() => startPracticeRecordingMigration(attempt + 1), 30_000);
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
    if (!row || isPracticeRecordingPath(row.storagePath, row.assetKey)) return;
    if (await installPracticeRecordingMove(row.assetKey, row.storagePath, row.movePath, row.byteSize)) {
      await manager.query('UPDATE media_assets SET storage_path = ?, original_name = ?, recording_move_path = ? WHERE id = ?',
        [row.movePath, path.posix.basename(row.movePath), row.storagePath, row.id]);
    }
  });
  // Keep both paths registered until the new path has committed, including during an interrupted move or a learning reset.
  return source.transaction(async (manager) => {
    const row = await readLocked(manager);
    if (!row || !isPracticeRecordingPath(row.storagePath, row.assetKey)) return false;
    if (!await removeMovedPracticeRecording(row.assetKey, row.storagePath, row.movePath)) return false;
    await manager.query('UPDATE media_assets SET recording_move_path = NULL WHERE id = ?', [row.id]);
    return true;
  });
}

export async function migratePracticeRecordings() {
  await ensureUserPracticeFolder();
  await ensureMediaTables();
  const [media, evaluations, auth] = await Promise.all([getDataSource('media'), getDataSource('aiEval'), getDataSource('auth')]);
  const summary = { moved: 0, unlinked: 0, deferred: 0 };
  let cursor = 0;
  for (;;) {
    const rows = await media.query(`SELECT ${assetFields} FROM media_assets WHERE id > ? AND ${eligible}
      AND storage_path IS NOT NULL AND (recording_move_path IS NOT NULL OR
        (storage_path NOT LIKE 'USER-Practice/%' AND storage_path NOT LIKE 'MockTESTs-Preperation/%'))
      ORDER BY id LIMIT 100`, [cursor]);
    if (!rows.length) break;
    cursor = rows.at(-1).id;
    const legacy = rows.filter((row) => !row.movePath && isLegacyPracticeRecordingPath(row.storagePath, row.assetKey) &&
      row.url === `/api/media/voice/${row.assetKey}` && row.assetKey.startsWith(`voice_${row.originalOwnerId}_`));
    const [references, accounts] = legacy.length ? await Promise.all([
      evaluations.query(`SELECT user_id AS ownerId, recording_url AS url, track, skill, task_slug AS taskSlug,
        source_ref_id AS questionCode, created_at AS recordedAt FROM ai_evaluations
        WHERE source_type = 'practice' AND learning_reset_id = 0 AND recording_url IN (${legacy.map(() => '?').join(',')})`,
      legacy.map(({ url }) => url)),
      auth.getRepository(User).createQueryBuilder('u').select(['u.id', 'u.name', 'u.email'])
        .where('u.id IN (:...ids) AND u.deletedAt IS NULL', { ids: [...new Set(legacy.map(({ ownerId }) => ownerId))] }).getMany(),
    ]) : [[], []];
    const users = new Map(accounts.map((user) => [Number(user.id), user]));

    for (const row of rows) {
      try {
        if (!row.movePath) {
          const owner = users.get(Number(row.ownerId));
          const matches = references.filter((ref) => ref.url === row.url && Number(ref.ownerId) === Number(row.ownerId));
          if (!owner || matches.length !== 1 || !legacy.includes(row)) {
            summary.unlinked += 1;
            continue;
          }
          const reference = matches[0];
          const question = await findPracticeRecordingQuestion(reference) ?? { questionCode: reference.questionCode };
          const extension = path.posix.extname(row.storagePath).slice(1).toLowerCase();
          const destination = practiceRecordingPath({ ...reference, owner, question, originalOwnerId: row.originalOwnerId }, row.assetKey, extension);
          if (!destination) {
            summary.deferred += 1;
            continue;
          }
          await media.query(`UPDATE media_assets SET recording_move_path = ?
            WHERE id = ? AND owner_user_id = ? AND BINARY storage_path = ? AND recording_move_path IS NULL AND ${eligible}`,
          [destination, row.id, row.ownerId, row.storagePath]);
        }
        if (await finishMove(media, row)) summary.moved += 1;
        else summary.deferred += 1;
      } catch {
        // Keep registered paths and files in place when provenance or storage cannot be verified.
        summary.deferred += 1;
      }
    }
  }
  if (Object.values(summary).some(Boolean)) console.log('[Practice recordings] Storage migration:', summary);
  return summary;
}
