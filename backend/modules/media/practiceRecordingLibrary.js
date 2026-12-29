import { getDataSource } from '../../config/database.js';
import { loadAccountNumbers } from '../auth/accountNumbers.model.js';
import { User } from '../auth/user.entity.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { ensureMediaLibrarySchema } from './media.model.js';
import { describeRecordingStorageFolders, pageRecordingFiles } from './mediaStorageFolders.js';
import {
  isAccountPracticeRecordingPath, isPracticeRecordingPath, updatePracticeRecordingPath, USER_PRACTICE_DIRECTORY, USER_PRACTICE_FOLDER,
} from './practiceRecordingPaths.js';

async function loadPracticeRecordings(folder = USER_PRACTICE_FOLDER) {
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  const relativePrefix = USER_PRACTICE_FOLDER.slice('/media-storage/'.length) + '/%';
  const query = source.getRepository('media_assets').createQueryBuilder('m').select([
    'm.id AS id', 'm.asset_key AS assetKey', 'm.storage_path AS storagePath', 'm.mime_type AS mimeType',
    'm.byte_size AS byteSize', 'm.created_at AS createdAt', 'm.owner_user_id AS ownerId',
  ]).where("m.purpose = 'user_recording' AND m.storage_provider = 'local' AND m.owner_user_id IS NOT NULL")
    .andWhere('m.trashed_at IS NULL AND m.purge_started_at IS NULL')
    .andWhere(visibleLearningData('media_assets', 'm'))
    .andWhere("m.storage_path LIKE :prefix ESCAPE '!'", { prefix: relativePrefix })
    .andWhere("BINARY m.file_url = CONCAT('/api/media/voice/', m.asset_key)");
  if (folder !== USER_PRACTICE_FOLDER) {
    const selectedPrefix = folder.slice('/media-storage/'.length).replace(/[!%_]/g, '!$&') + '/%';
    query.andWhere(`(m.storage_path LIKE :selectedPrefix ESCAPE '!' OR
      LOCATE(CONCAT('__recording_', SUBSTRING_INDEX(m.asset_key, '_', -1), '.'), SUBSTRING_INDEX(m.storage_path, '/', -1)) = 0)`,
    { selectedPrefix });
  }
  const rows = await query.getRawMany();
  const assets = rows.filter(({ storagePath, assetKey }) => isPracticeRecordingPath(storagePath, assetKey));
  const owners = [...new Set(assets.map(({ ownerId }) => Number(ownerId)))];
  const legacyOwners = new Set(assets.filter(({ storagePath, assetKey }) => !isAccountPracticeRecordingPath(storagePath, assetKey))
    .map(({ ownerId }) => Number(ownerId)));
  const blocked = new Set();
  const accounts = new Map();
  const profiles = new Map();
  for (let offset = 0; offset < owners.length; offset += 250) {
    const batch = owners.slice(offset, offset + 250);
    const legacy = batch.filter((id) => legacyOwners.has(id));
    const [hidden, numbers, users] = await Promise.all([
      listBlockedLearningOwners(batch), loadAccountNumbers(batch),
      legacy.length ? (await getDataSource('auth')).getRepository(User).createQueryBuilder('u')
        .select(['u.id', 'u.name', 'u.email']).where('u.id IN (:...ids)', { ids: legacy }).getMany() : [],
    ]);
    for (const id of hidden) blocked.add(id);
    for (const [id, accountNumber] of numbers) accounts.set(Number(id), accountNumber);
    for (const user of users) profiles.set(Number(user.id), user);
  }
  return assets.flatMap(({ storagePath, ownerId, ...asset }) => {
    const id = Number(ownerId);
    if (blocked.has(id)) return [];
    const accountNumber = accounts.get(id);
    const displayPath = isAccountPracticeRecordingPath(storagePath, asset.assetKey) ? storagePath
      : updatePracticeRecordingPath(storagePath, asset.assetKey, { ...profiles.get(id), id, accountNumber });
    if (!displayPath) return [];
    const parts = displayPath.split('/');
    const originalName = parts.pop();
    return [{
      ...asset, originalName, accountNumber, folder: '/media-storage/' + parts.join('/'),
      purpose: 'question_audio', practiceRecording: true,
      fileUrl: '/api/media/library/practice-recordings/' + asset.assetKey,
      storage: { source: 'media-storage', relativePath: storagePath, status: 'registered', registeredProvider: 'local' },
    }];
  });
}

export async function describeUserPracticeFolders() {
  return describeRecordingStorageFolders(USER_PRACTICE_DIRECTORY, await loadPracticeRecordings());
}

export async function listUserPracticeFiles(options) {
  const files = !options.purpose || options.purpose === 'question_audio' ? await loadPracticeRecordings(options.folder) : [];
  return pageRecordingFiles(files, options);
}
