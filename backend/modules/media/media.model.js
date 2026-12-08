import crypto from 'node:crypto';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';

/**
 * Ensures media asset metadata table exists in `u340392193_npte_media`.
 * Stores ONLY links (`file_url`), Hostinger SSD paths (`storage_path`), and metadata—never binary blobs.
 */
export async function ensureMediaTables() {
  await ensureTables('media', ['media_assets']);
}

let librarySchemaReady;

export function ensureMediaLibrarySchema() {
  librarySchemaReady ??= ensureMediaTables().catch((error) => {
    librarySchemaReady = undefined;
    throw error;
  });
  return librarySchemaReady;
}

function libraryQuery(source, userId, purpose) {
  const query = source.getRepository('media_assets').createQueryBuilder('media')
    .where('media.owner_user_id = :userId', scalarFields({ userId }))
    .andWhere("media.purpose IN ('image', 'question_audio', 'video')")
    .andWhere("media.file_url LIKE '/api/media/file/%'");
  if (purpose) query.andWhere('media.purpose = :purpose', scalarFields({ purpose }));
  return query;
}

const LIBRARY_SORTS = new Map([
  ['newest', ['media.created_at', 'DESC']],
  ['oldest', ['media.created_at', 'ASC']],
  ['largest', ['media.byte_size', 'DESC']],
  ['smallest', ['media.byte_size', 'ASC']],
  ['name', ['COALESCE(media.original_name, media.asset_key)', 'ASC']],
]);

export async function listLibraryMedia(userId, {
  purpose, search, beforeId, mimeType, days, sort, includeStorage = false, page = 1, pageSize = 30,
}) {
  const source = await getDataSource('media');
  const query = libraryQuery(source, userId, purpose);
  const formatsQuery = query.clone().select('LOWER(media.mime_type)', 'mimeType')
    .distinct(true).andWhere('media.mime_type IS NOT NULL').orderBy('mimeType', 'ASC');
  if (search) query.andWhere("LOCATE(:search, CONCAT_WS(' ', media.original_name, media.asset_key, media.transcript_text)) > 0", scalarFields({ search }));
  if (beforeId) query.andWhere('media.id < :beforeId', scalarFields({ beforeId }));
  if (mimeType) query.andWhere('media.mime_type = :mimeType', scalarFields({ mimeType }));
  if (days) query.andWhere('media.created_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL :days DAY)', scalarFields({ days }));

  const [total, formats] = await Promise.all([query.getCount(), formatsQuery.getRawMany()]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const order = LIBRARY_SORTS.get(sort);
  if (order) query.orderBy(...order);
  const items = await query.select([
    'media.id AS id', 'media.asset_key AS assetKey', 'media.purpose AS purpose', 'media.file_url AS fileUrl',
    'media.original_name AS originalName', 'media.mime_type AS mimeType', 'media.byte_size AS byteSize',
    'media.created_at AS createdAt', 'LEFT(media.transcript_text, 160) AS transcriptPreview',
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
  };
}

export async function listLegacyLibraryMedia(userId, purpose, byteSize) {
  const source = await getDataSource('media');
  return libraryQuery(source, userId, purpose).select('media.asset_key', 'assetKey')
    .andWhere('media.byte_size = :byteSize', scalarFields({ byteSize }))
    .andWhere("LEFT(media.asset_key, 7) <> 'sha256_'")
    .orderBy('media.id', 'ASC').getRawMany();
}

export async function listUserMediaAssets(userId) {
  const source = await getDataSource('media');
  const rows = await source.getRepository('media_assets').createQueryBuilder()
    .select([
      'id', 'asset_key AS assetKey', 'owner_user_id AS ownerUserId',
      'purpose', 'storage_provider AS storageProvider', 'file_url AS fileUrl',
      'storage_path AS storagePath', 'mime_type AS mimeType', 'byte_size AS byteSize',
      'duration_ms AS durationMs', 'transcript_text AS transcriptText', 'created_at AS createdAt',
    ])
    .where('owner_user_id = :userId', scalarFields({ userId }))
    .orderBy('id', 'DESC')
    .limit(100)
    .getRawMany();
  return rows;
}

export async function getMediaAssetByKey(assetKey) {
  const source = await getDataSource('media');
  const rows = await source.getRepository('media_assets').createQueryBuilder()
    .select([
      'id', 'asset_key AS assetKey', 'owner_user_id AS ownerUserId',
      'purpose', 'storage_provider AS storageProvider', 'file_url AS fileUrl',
      'storage_path AS storagePath', 'mime_type AS mimeType', 'byte_size AS byteSize',
      'duration_ms AS durationMs', 'transcript_text AS transcriptText',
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

export async function registerLibraryMedia(userId, payload) {
  const source = await getDataSource('media');
  const result = await source.createQueryBuilder().insert().into('media_assets')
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
  return { id: result.raw.insertId, ...payload };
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
