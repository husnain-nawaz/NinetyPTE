import { getDataSource } from '../../config/database.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { ensureMediaLibrarySchema } from './media.model.js';
import { describeRecordingStorageFolders, pageRecordingFiles } from './mediaStorageFolders.js';
import { isPracticeRecordingPath, USER_PRACTICE_DIRECTORY, USER_PRACTICE_FOLDER } from './practiceRecordingPaths.js';

async function loadPracticeRecordings(folder = USER_PRACTICE_FOLDER) {
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  const relativePrefix = folder.slice('/media-storage/'.length).replace(/[!%_]/g, '!$&') + '/%';
  const rows = await source.getRepository('media_assets').createQueryBuilder('m').select([
    'm.id AS id', 'm.asset_key AS assetKey', 'm.storage_path AS storagePath', 'm.mime_type AS mimeType',
    'm.byte_size AS byteSize', 'm.created_at AS createdAt', 'm.owner_user_id AS ownerId',
  ]).where("m.purpose = 'user_recording' AND m.storage_provider = 'local' AND m.owner_user_id IS NOT NULL")
    .andWhere('m.trashed_at IS NULL AND m.purge_started_at IS NULL')
    .andWhere(visibleLearningData('media_assets', 'm'))
    .andWhere("m.storage_path LIKE :prefix ESCAPE '!'", { prefix: relativePrefix })
    .andWhere("BINARY m.file_url = CONCAT('/api/media/voice/', m.asset_key)")
    .getRawMany();
  const assets = rows.filter(({ storagePath, assetKey }) => isPracticeRecordingPath(storagePath, assetKey));
  const owners = [...new Set(assets.map(({ ownerId }) => Number(ownerId)))];
  const blocked = new Set();
  for (let offset = 0; offset < owners.length; offset += 250) {
    for (const id of await listBlockedLearningOwners(owners.slice(offset, offset + 250))) blocked.add(id);
  }
  return assets.filter(({ ownerId }) => !blocked.has(Number(ownerId))).map(({ storagePath, ownerId: _ownerId, ...asset }) => {
    const parts = storagePath.split('/');
    const originalName = parts.pop();
    return {
      ...asset, originalName, folder: '/media-storage/' + parts.join('/'),
      purpose: 'question_audio', practiceRecording: true,
      fileUrl: '/api/media/library/practice-recordings/' + asset.assetKey,
      storage: { source: 'media-storage', relativePath: storagePath, status: 'registered', registeredProvider: 'local' },
    };
  });
}

export async function describeUserPracticeFolders() {
  return describeRecordingStorageFolders(USER_PRACTICE_DIRECTORY, await loadPracticeRecordings());
}

export async function listUserPracticeFiles(options) {
  const files = !options.purpose || options.purpose === 'question_audio' ? await loadPracticeRecordings(options.folder) : [];
  return pageRecordingFiles(files, options);
}
