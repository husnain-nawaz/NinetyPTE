import { getDataSource } from '../../config/database.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import {
  MOCK_PREPARATION_DIRECTORY, MOCK_PREPARATION_MODES, isMockRecordingPath, mockRecordingKey, mockRecordingPath,
} from '../../shared/mockPreparationStorage.js';
import { User } from '../auth/user.entity.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { ensureMediaLibrarySchema } from '../media/media.model.js';
import { describeRecordingStorageFolders, pageRecordingFiles } from '../media/mediaStorageFolders.js';
import { ensureMockPreparationFolders } from '../media/voiceStorage.service.js';
import { examSource } from './mockExamRuns.model.js';

const recordingUrl = "JSON_UNQUOTE(JSON_EXTRACT(r.response_json, '$.recordingUrl'))";
const recordedAnswers = (source) => source.createQueryBuilder()
  .from('mock_sessions', 's').innerJoin('mock_responses', 'r', 'r.session_id = s.id')
  .where(visibleLearningData('mock_sessions', 's'))
  .andWhere('s.exam_json IS NOT NULL');

export async function mockRecordingOwner(attemptId, assetKey) {
  if (!/^[1-9]\d{0,9}$/.test(attemptId) || !mockRecordingKey(`/api/media/voice/${assetKey}`)) return null;
  const row = await recordedAnswers(await examSource()).select('s.user_id', 'id')
    .andWhere('s.id = :attemptId', { attemptId })
    .andWhere(`BINARY ${recordingUrl} = :url`, { url: `/api/media/voice/${assetKey}` }).limit(1).getRawOne();
  return row ? Number(row.id) : null;
}

async function loadRecordings() {
  await ensureMediaLibrarySchema();
  const [source, media, auth] = await Promise.all([examSource(), getDataSource('media'), getDataSource('auth')]);
  const rows = await recordedAnswers(source).select([
    's.id AS attemptId', 's.user_id AS userId', 's.blueprint_code AS blueprintCode', 's.title AS title', 's.mode AS mode',
    'r.ordinal AS ordinal', `${recordingUrl} AS recordingUrl`,
    "JSON_EXTRACT(s.exam_json, '$.recordingOwner') AS owner",
    "JSON_EXTRACT(s.exam_json, CONCAT('$.questions[', r.ordinal, ']')) AS question",
  ]).andWhere(`${recordingUrl} LIKE '/api/media/voice/%'`).getRawMany();
  const links = new Map();
  for (const row of rows) {
    const assetKey = mockRecordingKey(row.recordingUrl);
    if (assetKey) links.set(assetKey, row);
  }
  const assets = [];
  const keys = [...links.keys()];
  for (let offset = 0; offset < keys.length; offset += 250) {
    assets.push(...await media.getRepository('media_assets').createQueryBuilder('m').select([
      'm.id AS id', 'm.asset_key AS assetKey', 'm.storage_path AS storagePath', 'm.mime_type AS mimeType',
      'm.byte_size AS byteSize', 'm.created_at AS createdAt', 'm.owner_user_id AS ownerId',
      'COALESCE(m.recording_origin_owner_id, m.owner_user_id) AS originalOwnerId',
    ]).where("m.purpose = 'user_recording' AND m.storage_provider = 'local' AND m.trashed_at IS NULL AND m.purge_started_at IS NULL")
      .andWhere(visibleLearningData('media_assets', 'm'))
      .andWhere('m.asset_key IN (:...keys)', { keys: keys.slice(offset, offset + 250) }).getRawMany());
  }

  // Pre-existing files retain their original location and are represented in the folder tree through the saved attempt.
  const legacy = assets.filter(({ assetKey, storagePath }) => !isMockRecordingPath(storagePath, assetKey));
  const ownerIds = [...new Set(legacy.map(({ ownerId }) => ownerId))];
  const observedOwners = [...new Set(assets.map(({ ownerId }) => Number(ownerId)))];
  const blocked = new Set();
  for (let offset = 0; offset < observedOwners.length; offset += 250) {
    for (const id of await listBlockedLearningOwners(observedOwners.slice(offset, offset + 250))) blocked.add(id);
  }
  const users = new Map();
  for (let offset = 0; offset < ownerIds.length; offset += 250) {
    const batch = await auth.getRepository(User).createQueryBuilder('u').select(['u.id', 'u.name', 'u.email'])
      .where('u.id IN (:...ids)', { ids: ownerIds.slice(offset, offset + 250) }).getMany();
    for (const user of batch) users.set(Number(user.id), user);
  }

  return assets.flatMap(({ storagePath, ownerId, originalOwnerId, ...asset }) => {
    const row = links.get(asset.assetKey);
    if (Number(ownerId) !== Number(row.userId) || blocked.has(Number(ownerId))) return [];
    const question = parseJsonColumn(row.question);
    const owner = { ...(parseJsonColumn(row.owner) ?? users.get(Number(ownerId))), id: ownerId };
    const relativePath = isMockRecordingPath(storagePath, asset.assetKey) ? storagePath : question && mockRecordingPath({
      owner, exam: row, attemptId: row.attemptId, ordinal: Number(row.ordinal), question,
    }, asset.assetKey, /\.([a-z0-9]{2,8})$/.exec(storagePath)?.[1] ?? 'webm', originalOwnerId);
    if (!relativePath) return [];
    const parts = relativePath.split('/');
    const originalName = parts.pop();
    return [{
      ...asset, originalName, folder: '/media-storage/' + parts.join('/'),
      purpose: 'question_audio', mockRecording: true,
      fileUrl: `/api/media/library/mock-recordings/${row.attemptId}/${asset.assetKey}`,
      storage: { source: 'media-storage', relativePath: storagePath, status: 'registered', registeredProvider: 'local' },
    }];
  });
}

export async function describeMockPreparationFolders() {
  const files = await loadRecordings();
  await ensureMockPreparationFolders();
  return describeRecordingStorageFolders(MOCK_PREPARATION_DIRECTORY, files, Object.values(MOCK_PREPARATION_MODES));
}

export async function listMockPreparationFiles(options) {
  const files = !options.purpose || options.purpose === 'question_audio' ? await loadRecordings() : [];
  return pageRecordingFiles(files, options);
}
