import crypto from 'node:crypto';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { isMockRecordingPath } from '../../shared/mockPreparationStorage.js';
import { GRADING_MEDIA_KEY_PREFIX, REGULAR_MEDIA_KEY_PREFIX, isGradingMediaKey, libraryAssetKey } from './managedMediaReference.js';
import { GENERAL_MEDIA_FOLDER, QUESTION_MEDIA_ROOT } from './mediaUploadTargets.js';
import { retiredLearningDate, visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { getExternalRecordingCutoffs } from '../learning-data/learningDataAccess.js';

/**
 * Ensures media asset metadata table exists in `u340392193_npte_media`.
 * Stores ONLY links (`file_url`), Hostinger SSD paths (`storage_path`), and metadata—never binary blobs.
 */
let librarySchemaReady;

export function ensureMediaTables() {
  librarySchemaReady ??= ensureTables('media', ['media_assets']).catch((error) => {
    librarySchemaReady = undefined;
    throw error;
  });
  return librarySchemaReady;
}

export const ensureMediaLibrarySchema = ensureMediaTables;

function libraryQuery(source, userId, purpose) {
  const query = source.getRepository('media_assets').createQueryBuilder('media')
    .where('media.owner_user_id = :userId', scalarFields({ userId }))
    .andWhere("media.purpose IN ('image', 'question_audio', 'video', 'resource')")
    .andWhere("media.file_url LIKE '/api/media/file/%'");
  if (purpose === 'general') query.andWhere('media.storage_path LIKE :generalPath', { generalPath: `${GENERAL_MEDIA_FOLDER}/%` });
  else if (purpose) query.andWhere('media.purpose = :purpose', scalarFields({ purpose }));
  return query;
}

async function withLockedLibraryAsset(userId, id, includeGradingMedia, action) {
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  return source.transaction(async (manager) => {
    const asset = await libraryQuery(manager, userId)
      .andWhere('media.id = :id', { id }).setLock('pessimistic_write')
      .select([
        'media.id AS id', 'media.asset_key AS assetKey', 'media.file_url AS fileUrl', 'media.purpose AS purpose',
        'media.storage_provider AS storageProvider', 'media.storage_path AS storagePath',
        'media.trashed_at AS trashedAt', 'media.purge_started_at AS purgeStartedAt',
      ]).getRawOne();
    if (!asset || !libraryAssetKey(asset.fileUrl) || asset.fileUrl !== `/api/media/file/${asset.assetKey}`) return null;
    if (isGradingMediaKey(asset.assetKey) && !includeGradingMedia) {
      throw Object.assign(new Error('Administrator access is required to manage recycled grading media.'), { statusCode: 403 });
    }
    return action(manager, asset);
  });
}

export function trashOwnedLibraryMedia(userId, id, includeGradingMedia, findAttachments) {
  return withLockedLibraryAsset(userId, id, includeGradingMedia, async (manager, asset) => {
    if (!asset.trashedAt) {
      const questionAttachments = await findAttachments(asset);
      if (questionAttachments.length) return { questionAttachments };
      await manager.update('media_assets', { id }, { trashed_at: () => 'CURRENT_TIMESTAMP' });
    }
    return { id };
  });
}

export function restoreOwnedLibraryMedia(userId, id, includeGradingMedia) {
  return withLockedLibraryAsset(userId, id, includeGradingMedia, async (manager, asset) => {
    if (asset.purgeStartedAt) {
      throw Object.assign(new Error('Permanent deletion has started. Retry permanent deletion to finish removing the file.'), { statusCode: 409 });
    }
    if (asset.trashedAt) await manager.update('media_assets', { id }, { trashed_at: null });
    return { id };
  });
}

export function withLibraryAssetForRepair(userId, id, repair) {
  return withLockedLibraryAsset(userId, id, true, (manager, asset) => repair(asset));
}

export async function purgeOwnedLibraryMedia(userId, id, includeGradingMedia, { findAttachments, removeFile }) {
  const marked = await withLockedLibraryAsset(userId, id, includeGradingMedia, async (manager, asset) => {
    if (!asset.trashedAt) {
      throw Object.assign(new Error('Move this file to the Recycle Bin before permanently deleting it.'), { statusCode: 409 });
    }
    const questionAttachments = await findAttachments(asset);
    if (questionAttachments.length) return { questionAttachments };
    if (!asset.purgeStartedAt) {
      await manager.update('media_assets', { id }, { purge_started_at: () => 'CURRENT_TIMESTAMP' });
    }
    return { id };
  });
  if (!marked?.id) return marked;

  // Keep the row retryable if storage removal or database cleanup is interrupted.
  await withLockedLibraryAsset(userId, id, includeGradingMedia, async (manager, asset) => {
    if (!asset.purgeStartedAt) throw new Error('Permanent media deletion has not been started.');
    await removeFile(asset);
    await manager.delete('media_assets', { id });
    try {
      await manager.createQueryBuilder().delete().from('media_blobs')
        .where('asset_key = :assetKey', { assetKey: asset.assetKey }).execute();
    } catch (error) {
      if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
    }
  });
  return marked;
}

export async function withQuestionMediaAssets({ audioUrl, imageUrl, videoUrl, mediaAssetId, isActive, skill, taskSlug, track, publishToBoth }, save) {
  const urls = [audioUrl, imageUrl, videoUrl];
  const keys = [...new Set(urls.map(libraryAssetKey).filter(Boolean))];
  const id = Number(mediaAssetId);
  const hasId = Number.isSafeInteger(id) && id > 0;
  if (!keys.length && !hasId) return save();

  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  return source.transaction(async (manager) => {
    // Save the question while holding the same media rows that deletion locks.
    const query = manager.getRepository('media_assets').createQueryBuilder('media')
      .select(['media.id AS id', 'media.asset_key AS assetKey', 'media.purpose AS purpose', 'media.trashed_at AS trashedAt',
        'media.storage_path AS storagePath'])
      .setLock('pessimistic_write');
    if (keys.length) query.where('media.asset_key IN (:...keys)', { keys });
    if (hasId) query.orWhere('media.id = :id', { id });
    const assets = await query.getRawMany();
    const urlsByPurpose = { question_audio: audioUrl, image: imageUrl, video: videoUrl };
    const referenced = assets.filter((asset) => {
      const explicitUrl = urlsByPurpose[asset.purpose];
      return keys.includes(asset.assetKey.toLowerCase()) ||
        (Number(asset.id) === id && !(typeof explicitUrl === 'string' && explicitUrl.trim()));
    });
    if (referenced.some(({ trashedAt }) => trashedAt)) {
      throw Object.assign(new Error('Restore the media file from the Recycle Bin before attaching it.'), { statusCode: 409 });
    }
    const module = `${QUESTION_MEDIA_ROOT}/${skill}/${taskSlug}`;
    if (referenced.some(({ storagePath, assetKey, purpose }) => {
      if (storagePath?.startsWith(`${GENERAL_MEDIA_FOLDER}/`)) return true;
      if (!assetKey.startsWith('qmedia_')) return false;
      const wrongField = Object.entries(urlsByPurpose).some(([field, url]) => field !== purpose && libraryAssetKey(url) === assetKey);
      return wrongField || !storagePath?.startsWith(`${module}/`) ||
        (!publishToBoth && !storagePath.startsWith(`${module}/${track}/`) && !storagePath.startsWith(`${module}/linked/`));
    })) {
      throw Object.assign(new Error('Choose a file for this media type, question module and track. Upload the file from the question editor to place it there.'), { statusCode: 409 });
    }
    if (isActive && [...keys, ...assets.map(({ assetKey }) => assetKey)].some(isGradingMediaKey)) {
      throw Object.assign(new Error('Questions with protected grading media must remain drafts.'), { statusCode: 403 });
    }
    const found = new Set(assets.map(({ assetKey }) => assetKey.toLowerCase()));
    const missing = keys.filter((key) => !found.has(key));
    if (missing.length) {
      // Older public URLs may still resolve to a blob without an asset row.
      try {
        const blobs = await manager.createQueryBuilder().select('asset_key', 'assetKey').from('media_blobs', 'blob')
          .where('asset_key IN (:...missing)', { missing }).andWhere('OCTET_LENGTH(blob_data) > 0').getRawMany();
        for (const { assetKey } of blobs) found.add(assetKey.toLowerCase());
      } catch (error) {
        if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
      }
    }
    const missingLegacyId = hasId && !urls.some((url) => typeof url === 'string' && url.trim()) &&
      !assets.some((asset) => Number(asset.id) === id);
    if (missing.some((key) => !found.has(key)) || missingLegacyId) {
      throw Object.assign(new Error('An attached media file is unavailable. Choose a file from File Manager again.'), { statusCode: 409 });
    }
    return save();
  });
}

const LIBRARY_NAME = "COALESCE(NULLIF(TRIM(media.original_name), ''), media.asset_key)";
const LIBRARY_SORTS = new Map([
  ['newest', ['media.created_at', 'DESC']],
  ['oldest', ['media.created_at', 'ASC']],
  ['largest', ['media.byte_size', 'DESC']],
  ['smallest', ['media.byte_size', 'ASC']],
  ['name', ['COALESCE(media.original_name, media.asset_key)', 'ASC']],
  ['reverseName', [LIBRARY_NAME, 'DESC']],
]);

function listableMedia(source, userId, purpose, includeGradingMedia, recycled = false) {
  const query = libraryQuery(source, userId, purpose)
    .andWhere(recycled ? 'media.trashed_at IS NOT NULL' : 'media.trashed_at IS NULL');
  if (!includeGradingMedia) {
    query.andWhere('LEFT(media.asset_key, :prefixSize) <> :gradingPrefix', {
      prefixSize: GRADING_MEDIA_KEY_PREFIX.length,
      gradingPrefix: GRADING_MEDIA_KEY_PREFIX,
    });
  }
  return query;
}

export async function listLibraryStorageAssets(userId, includeGradingMedia) {
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  return listableMedia(source, userId, undefined, includeGradingMedia).select([
    'media.id AS id', 'media.asset_key AS assetKey', 'media.purpose AS purpose',
    'media.storage_provider AS storageProvider', 'media.storage_path AS storagePath',
  ]).getRawMany();
}

export async function listLibraryDownloadAssets(userId, ids, includeGradingMedia) {
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  return listableMedia(source, userId, undefined, includeGradingMedia)
    .andWhere('media.id IN (:...ids)', { ids })
    .select([
      'media.id AS id', 'media.asset_key AS assetKey', 'media.file_url AS fileUrl', 'media.original_name AS originalName',
      'media.storage_provider AS storageProvider', 'media.storage_path AS storagePath',
    ]).getRawMany();
}

export async function listQuestionArchiveMedia(ids, assetKeys) {
  if (!ids.length && !assetKeys.length) return [];
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  const query = source.createQueryBuilder().select('media.*').from('media_assets', 'media');
  if (ids.length) query.where('media.id IN (:...ids)', { ids });
  if (assetKeys.length) query.orWhere('media.asset_key IN (:...assetKeys)', { assetKeys });
  return query.getRawMany();
}

export async function listLibraryMedia(userId, {
  purpose, search, beforeId, mimeType, days, sort, includeStorage = false, includeGradingMedia = false, page = 1, pageSize = 30,
  assetId, assetIds, browser = false, usage = 'all', countsOnly = false, summaryOnly = false, questionReferences, recycled = false,
  questionTarget,
}) {
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  const query = listableMedia(source, userId, purpose, includeGradingMedia, recycled);
  if (questionTarget) {
    const module = `${QUESTION_MEDIA_ROOT}/${questionTarget.key}`;
    const paths = questionTarget.track === 'linked' ? questionTarget.tracks : [questionTarget.track, 'linked'];
    const conditions = paths.map((track, index) => {
      query.setParameter(`scope${index}`, `${module}/${track}/%`);
      return `media.storage_path LIKE :scope${index}`;
    });
    query.andWhere(`(${conditions.join(' OR ')} OR COALESCE(media.storage_path, '') NOT LIKE :questionRoot AND COALESCE(media.storage_path, '') NOT LIKE :generalRoot)`, {
      questionRoot: `${QUESTION_MEDIA_ROOT}/%`, generalRoot: `${GENERAL_MEDIA_FOLDER}/%`,
    });
  }
  if (assetIds) query.andWhere(assetIds.length ? 'media.id IN (:...folderAssetIds)' : '0 = 1', { folderAssetIds: assetIds });
  if (summaryOnly) {
    const rows = await query.select('media.purpose', 'purpose').addSelect('COUNT(*)', 'count')
      .addSelect('SUM(CASE WHEN media.storage_path LIKE :generalPath THEN 1 ELSE 0 END)', 'generalCount')
      .setParameter('generalPath', `${GENERAL_MEDIA_FOLDER}/%`)
      .addSelect('SUM(media.byte_size)', 'bytes').groupBy('media.purpose').getRawMany();
    const counts = Object.fromEntries(rows.map(({ purpose: type, count }) => [type, Number(count)]));
    counts.general = rows.reduce((sum, row) => sum + Number(row.generalCount), 0);
    const total = rows.reduce((sum, row) => sum + Number(row.count), 0);
    const bytes = rows.reduce((sum, row) => sum + Number(row.bytes), 0);
    return { summary: { counts, total, bytes } };
  }
  const formatsQuery = query.clone().select('LOWER(media.mime_type)', 'mimeType')
    .distinct(true).andWhere('media.mime_type IS NOT NULL').orderBy('mimeType', 'ASC');
  if (search) {
    const condition = browser ? `LOCATE(LOWER(:search), LOWER(${LIBRARY_NAME})) > 0` :
      "LOCATE(:search, CONCAT_WS(' ', media.original_name, media.asset_key, media.transcript_text)) > 0";
    query.andWhere(condition, scalarFields({ search }));
  }
  if (assetId) query.andWhere('media.id = :assetId', { assetId });
  if (beforeId) query.andWhere('media.id < :beforeId', scalarFields({ beforeId }));
  if (mimeType) query.andWhere('media.mime_type = :mimeType', scalarFields({ mimeType }));
  if (days) query.andWhere('media.created_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL :days DAY)', scalarFields({ days }));

  let usageCounts;
  if (questionReferences) {
    const { assetKeys, legacyIds } = questionReferences;
    const conditions = [];
    if (assetKeys.length) {
      conditions.push('media.asset_key IN (:...questionAssetKeys)');
      query.setParameter('questionAssetKeys', assetKeys);
    }
    for (const [index, [type, ids]] of legacyIds.entries()) {
      if (!ids.length) continue;
      conditions.push(`(media.purpose = :legacyPurpose${index} AND media.id IN (:...legacyIds${index}))`);
      query.setParameters({ [`legacyPurpose${index}`]: type, [`legacyIds${index}`]: ids });
    }
    const attachmentPredicate = conditions.length ? `(${conditions.join(' OR ')})` : '0 = 1';
    const counts = await query.clone().select('COUNT(*)', 'allFiles')
      .addSelect(`COALESCE(SUM(CASE WHEN ${attachmentPredicate} THEN 1 ELSE 0 END), 0)`, 'attached').getRawOne();
    const all = Number(counts.allFiles);
    const attached = Number(counts.attached);
    usageCounts = { all, attached, unattached: all - attached };
    if (countsOnly) return { usageCounts };
    if (usage !== 'all') query.andWhere(usage === 'attached' ? attachmentPredicate : `NOT (${attachmentPredicate})`);
  }

  const [total, formats] = await Promise.all([
    usageCounts ? usageCounts[usage] : query.getCount(),
    browser ? [] : formatsQuery.getRawMany(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  let order = browser && sort === 'name' ? [LIBRARY_NAME, 'ASC'] : LIBRARY_SORTS.get(sort);
  if (recycled && (!order || sort === 'newest' || sort === 'oldest')) {
    order = ['media.trashed_at', sort === 'oldest' ? 'ASC' : 'DESC'];
  }
  if (order) query.orderBy(...order);
  const items = await query.select([
    'media.id AS id', 'media.asset_key AS assetKey', 'media.purpose AS purpose', 'media.file_url AS fileUrl',
    'media.original_name AS originalName', 'media.mime_type AS mimeType', 'media.byte_size AS byteSize',
    'media.created_at AS createdAt',
    ...(recycled ? ['media.trashed_at AS trashedAt', 'media.purge_started_at IS NOT NULL AS purging'] : []),
    ...(!browser ? ['LEFT(media.transcript_text, 160) AS transcriptPreview'] : []),
    ...(includeStorage ? ['media.storage_provider AS storageProvider', 'media.storage_path AS storagePath'] : []),
  ]).addOrderBy('media.id', sort === 'oldest' ? 'ASC' : 'DESC')
    .limit(pageSize).offset((currentPage - 1) * pageSize).getRawMany();
  return {
    items,
    formats: formats.map(({ mimeType }) => mimeType),
    total,
    totalPages,
    page: currentPage,
    pageSize,
    nextCursor: !sort && currentPage < totalPages ? items.at(-1)?.id ?? null : null,
    ...(usageCounts && { usageCounts }),
  };
}

export async function listLibraryMediaPairKeys(afterId, limit) {
  const source = await getDataSource('media');
  return source.createQueryBuilder().select(['grading.id AS id', 'grading.asset_key AS assetKey'])
    .from('media_assets', 'grading')
    .innerJoin('media_assets', 'regular', 'regular.asset_key = CONCAT(:regularPrefix, SUBSTRING(grading.asset_key, :hashStart))')
    .where('grading.id > :afterId AND LEFT(grading.asset_key, :gradingPrefixSize) = :gradingPrefix', {
      afterId,
      gradingPrefix: GRADING_MEDIA_KEY_PREFIX,
      gradingPrefixSize: GRADING_MEDIA_KEY_PREFIX.length,
      regularPrefix: REGULAR_MEDIA_KEY_PREFIX,
      hashStart: GRADING_MEDIA_KEY_PREFIX.length + 1,
    })
    .orderBy('grading.id', 'ASC').limit(limit).getRawMany();
}

export async function withLibraryMediaPair(keys, apply, check) {
  await ensureMediaLibrarySchema();
  const source = await getDataSource('media');
  const select = (manager) => manager.createQueryBuilder().select([
    'media.asset_key AS assetKey', 'media.owner_user_id AS ownerUserId', 'media.purpose AS purpose',
    'media.file_url AS fileUrl', 'media.storage_provider AS storageProvider',
    'media.storage_path AS storagePath', 'media.byte_size AS byteSize',
  ]).from('media_assets', 'media').where('media.asset_key IN (:...keys)', { keys })
    .andWhere('media.trashed_at IS NULL').orderBy('media.asset_key', 'ASC');
  const matches = await select(source.manager).getRawMany();
  if (!apply || matches.length !== keys.length) return check(matches);

  // Serialize with File Manager deletion and other attempts to consolidate the same paths.
  return source.transaction(async (manager) => check(await select(manager).setLock('pessimistic_write').getRawMany()));
}

export async function listUserMediaAssets(userId) {
  await ensureMediaTables();
  const [source, { hiddenThrough }] = await Promise.all([getDataSource('media'), getExternalRecordingCutoffs(userId)]);
  const query = source.getRepository('media_assets').createQueryBuilder()
    .select([
      'id', 'asset_key AS assetKey', 'owner_user_id AS ownerUserId',
      'purpose', 'storage_provider AS storageProvider', 'file_url AS fileUrl',
      'storage_path AS storagePath', 'mime_type AS mimeType', 'byte_size AS byteSize',
      'duration_ms AS durationMs', 'transcript_text AS transcriptText', 'created_at AS createdAt',
    ])
    .where('owner_user_id = :userId AND trashed_at IS NULL', scalarFields({ userId }))
    .andWhere(visibleLearningData('media_assets'))
    .orderBy('id', 'DESC')
    .limit(100);
  // Older resets did not tag metadata for recordings hosted outside the app.
  if (hiddenThrough) {
    query.andWhere("(purpose <> 'user_recording' OR storage_provider <> 'external' OR created_at > FROM_UNIXTIME(:cutoff))",
      { cutoff: new Date(hiddenThrough).getTime() / 1000 });
  }
  return query.getRawMany();
}

function voiceAssetKey(url) {
  return typeof url === 'string' && /^\/api\/media\/voice\/(voice_\d+_[a-f\d]{20})$/i.exec(url)?.[1];
}

export async function getVoiceAssetOwners(recordingUrls, { forCommunity = false } = {}) {
  const keys = [...new Set(recordingUrls.map(voiceAssetKey).filter(Boolean))];
  if (!keys.length) return new Map();
  await ensureMediaTables();
  const source = await getDataSource('media');
  const query = source.getRepository('media_assets').createQueryBuilder()
    .select(['asset_key AS assetKey', 'owner_user_id AS ownerId', 'storage_path AS storagePath'])
    .where('asset_key IN (:...keys)', { keys })
    .andWhere("purpose = 'user_recording' AND purge_started_at IS NULL AND trashed_at IS NULL");
  if (forCommunity) query.andWhere(visibleLearningData('media_assets'));
  const rows = await query.getRawMany();
  const owners = new Map();
  for (const { assetKey, storagePath, ownerId } of rows) {
    if (forCommunity && isMockRecordingPath(storagePath, assetKey)) continue;
    owners.set('/api/media/voice/' + assetKey, Number(ownerId));
  }
  return owners;
}

export async function getOwnedVoiceAssetKey(recordingUrl, userId, options) {
  const owners = await getVoiceAssetOwners([recordingUrl], options);
  return owners.get(recordingUrl) === userId ? voiceAssetKey(recordingUrl) : null;
}

export async function getMediaAssetByKey(assetKey) {
  await ensureMediaTables();
  const source = await getDataSource('media');
  const rows = await source.getRepository('media_assets').createQueryBuilder()
    .select([
      'id', 'asset_key AS assetKey', 'owner_user_id AS ownerUserId',
      'purpose', 'storage_provider AS storageProvider', 'file_url AS fileUrl',
      'storage_path AS storagePath', 'recording_move_path AS recordingMovePath',
      'mime_type AS mimeType', 'byte_size AS byteSize', 'original_name AS originalName',
      'duration_ms AS durationMs', 'transcript_text AS transcriptText',
      'trashed_at AS trashedAt', 'purge_started_at AS purgeStartedAt',
      'learning_reset_id AS learningResetId',
      `created_at > ${retiredLearningDate('created_at')} AS learningWithinRetention`,
      `CASE WHEN purpose = 'user_recording' THEN (${visibleLearningData('media_assets')}) ELSE 1 END AS learningVisible`,
    ])
    .where('asset_key = :assetKey', scalarFields({ assetKey }))
    .limit(1)
    .getRawMany();
  return rows?.[0] || null;
}

export async function registerMediaAsset(userId, payload) {
  const source = await getDataSource('media');
  const assetKey = payload.assetKey || `asset_${crypto.randomBytes(12).toString('hex')}`;
  const res = await source.createQueryBuilder().insert().into('media_assets')
    .values(scalarFields({
      asset_key: assetKey,
      owner_user_id: userId || null,
      purpose: payload.purpose || 'user_recording',
      storage_provider: payload.storageProvider || 'local',
      file_url: payload.fileUrl,
      storage_path: payload.storagePath || null,
      mime_type: payload.mimeType || null,
      byte_size: Number(payload.byteSize) || 0,
      duration_ms: payload.durationMs ?? null,
      transcript_text: payload.transcriptText || null,
    }))
    .updateEntity(false).execute();
  return { id: res.raw.insertId, assetKey, fileUrl: payload.fileUrl };
}

export async function registerLibraryMedia(userId, payload, install) {
  const source = await getDataSource('media');
  return source.transaction(async (manager) => {
    const result = await manager.createQueryBuilder().insert().into('media_assets')
      .values(scalarFields({
        asset_key: payload.assetKey,
        owner_user_id: userId,
        purpose: payload.purpose,
        file_url: payload.fileUrl,
        storage_path: payload.storagePath,
        mime_type: payload.mimeType,
        byte_size: payload.byteSize,
        duration_ms: payload.durationMs,
        transcript_text: payload.transcriptText,
        original_name: payload.originalName,
      }))
      .updateEntity(false).execute();
    await install();
    return { id: result.raw.insertId, ...payload };
  });
}

/**
 * Legacy read-only helper for any older question media written before SSD migration.
 */
export async function getLegacyMediaBlobByKey(assetKey) {
  try {
    const source = await getDataSource('media');
    const rows = await source.createQueryBuilder()
      .select([
        'asset_key AS assetKey', 'mime_type AS mimeType', 'byte_size AS byteSize',
        'blob_data AS blobData',
      ])
      .from('media_blobs', 'media_blobs')
      .where('asset_key = :assetKey', scalarFields({ assetKey }))
      .limit(1)
      .getRawMany();
    return rows?.[0] || null;
  } catch {
    return null;
  }
}

export async function listLegacyMediaBlobKeys(assetKeys) {
  if (!assetKeys.length) return new Set();
  try {
    const source = await getDataSource('media');
    const rows = await source.createQueryBuilder()
      .select('asset_key', 'assetKey')
      .from('media_blobs', 'media_blobs')
      .where('asset_key IN (:...assetKeys)', { assetKeys })
      .andWhere('OCTET_LENGTH(blob_data) > 0')
      .getRawMany();
    return new Set(rows.map(({ assetKey }) => assetKey));
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') return new Set();
    throw error;
  }
}
