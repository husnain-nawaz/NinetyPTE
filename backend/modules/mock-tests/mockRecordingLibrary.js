import { getDataSource } from '../../config/database.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import {
  MOCK_PREPARATION_FOLDER, MOCK_PREPARATION_MODES, isMockRecordingPath, mockRecordingKey, mockRecordingPath,
} from '../../shared/mockPreparationStorage.js';
import { User } from '../auth/user.entity.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { ensureMediaLibrarySchema } from '../media/media.model.js';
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
  const folders = new Map();
  const add = (id, parentId, label) => {
    if (!folders.has(id)) {
      folders.set(id, { id, parentId, label, children: [], count: 0, counts: { question_audio: 0 } });
      folders.get(parentId)?.children.push(id);
    }
    return folders.get(id);
  };
  add(MOCK_PREPARATION_FOLDER, '/media-storage', MOCK_PREPARATION_FOLDER.split('/').at(-1));
  for (const mode of Object.values(MOCK_PREPARATION_MODES)) add(`${MOCK_PREPARATION_FOLDER}/${mode}`, MOCK_PREPARATION_FOLDER, mode);
  for (const file of files) {
    let parent = '/media-storage';
    for (const part of file.folder.slice(parent.length + 1).split('/')) {
      const id = `${parent}/${part}`;
      const node = add(id, parent, part);
      node.count += 1;
      node.counts.question_audio += 1;
      parent = id;
    }
  }
  await ensureMockPreparationFolders();
  return [...folders.values()];
}

export async function listMockPreparationFiles({ folder, purpose, page, pageSize, search, sort, days, mimeType }) {
  const query = search.toLowerCase();
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const files = !purpose || purpose === 'question_audio' ? (await loadRecordings()).filter((file) =>
    (file.folder === folder || (query && file.folder.startsWith(folder + '/'))) &&
    (!query || `${file.folder}/${file.originalName}`.toLowerCase().includes(query)) &&
    (!mimeType || file.mimeType === mimeType) && (!days || new Date(file.createdAt).getTime() >= since)) : [];
  const compare = {
    name: (a, b) => a.originalName.localeCompare(b.originalName),
    reverseName: (a, b) => b.originalName.localeCompare(a.originalName),
    largest: (a, b) => b.byteSize - a.byteSize, smallest: (a, b) => a.byteSize - b.byteSize,
    oldest: (a, b) => a.id - b.id, newest: (a, b) => b.id - a.id,
  };
  files.sort(Object.hasOwn(compare, sort) ? compare[sort] : compare.newest);
  const total = files.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  return { items: files.slice(start, start + pageSize), total, totalPages, page: currentPage, pageSize, formats: [] };
}
