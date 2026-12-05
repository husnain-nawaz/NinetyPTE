import crypto from 'node:crypto';
import { getPool } from '../../config/database.js';

const getMediaPool = () => getPool('media');

/**
 * Ensures media asset metadata table exists in `u340392193_npte_media`.
 * Stores ONLY links (`file_url`), Hostinger SSD paths (`storage_path`), and metadata—never binary blobs.
 */
export async function ensureMediaTables() {
  const pool = getMediaPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS media_assets (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      asset_key VARCHAR(96) NOT NULL UNIQUE,
      owner_user_id INT UNSIGNED NULL,
      purpose ENUM('question_audio', 'user_recording', 'video', 'image') NOT NULL DEFAULT 'user_recording',
      storage_provider ENUM('local', 'r2', 's3', 'external') NOT NULL DEFAULT 'local',
      file_url VARCHAR(512) NOT NULL,
      storage_path VARCHAR(512) NULL,
      mime_type VARCHAR(96) NULL,
      original_name VARCHAR(255) NULL,
      byte_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
      duration_ms INT UNSIGNED NULL,
      transcript_text LONGTEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_media_owner (owner_user_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [storageCols] = await pool.query("SHOW COLUMNS FROM media_assets LIKE 'storage_path'");
  if (!storageCols.length) {
    await pool.query('ALTER TABLE media_assets ADD COLUMN storage_path VARCHAR(512) NULL AFTER file_url');
  }
}

let librarySchemaReady;

export function ensureMediaLibrarySchema() {
  librarySchemaReady ??= (async () => {
    await ensureMediaTables();
    const pool = getMediaPool();
    const [columns] = await pool.query("SHOW COLUMNS FROM media_assets WHERE Field = 'original_name'");
    if (columns.length) return;
    try {
      await pool.query('ALTER TABLE media_assets ADD COLUMN original_name VARCHAR(255) NULL');
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  })().catch((error) => {
    librarySchemaReady = undefined;
    throw error;
  });
  return librarySchemaReady;
}

const LIBRARY_SCOPE = "owner_user_id = ? AND purpose IN ('image', 'question_audio') AND file_url LIKE '/api/media/file/%'";
const LIBRARY_SORTS = new Map([
  ['newest', 'created_at DESC, id DESC'],
  ['oldest', 'created_at ASC, id ASC'],
  ['largest', 'byte_size DESC, id DESC'],
  ['smallest', 'byte_size ASC, id DESC'],
  ['name', 'COALESCE(original_name, asset_key) ASC, id DESC'],
]);

export async function listLibraryMedia(userId, {
  purpose, search, beforeId, mimeType, days, sort, page = 1, pageSize = 30,
}) {
  const filters = [LIBRARY_SCOPE];
  const params = [userId];
  if (purpose) {
    filters.push('purpose = ?');
    params.push(purpose);
  }
  const formatScope = filters.join(' AND ');
  const formatParams = [...params];
  if (search) {
    filters.push("LOCATE(?, CONCAT_WS(' ', original_name, asset_key, transcript_text)) > 0");
    params.push(search);
  }
  if (beforeId) {
    filters.push('id < ?');
    params.push(beforeId);
  }
  if (mimeType) {
    filters.push('mime_type = ?');
    params.push(mimeType);
  }
  if (days) {
    filters.push('created_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL ? DAY)');
    params.push(days);
  }

  const pool = getMediaPool();
  const where = filters.join(' AND ');
  const [countResult, formatResult] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS total FROM media_assets WHERE ${where}`, params),
    pool.query(`SELECT DISTINCT LOWER(mime_type) AS mimeType FROM media_assets
                WHERE ${formatScope} AND mime_type IS NOT NULL ORDER BY mime_type`, formatParams),
  ]);
  const total = Number(countResult[0][0].total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const orderBy = LIBRARY_SORTS.get(sort) || 'id DESC';
  const [items] = await pool.query(
    `SELECT id, asset_key AS assetKey, purpose, file_url AS fileUrl, original_name AS originalName,
            mime_type AS mimeType, byte_size AS byteSize, created_at AS createdAt,
            LEFT(transcript_text, 160) AS transcriptPreview
     FROM media_assets WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [...params, pageSize, (currentPage - 1) * pageSize]
  );
  return {
    items,
    formats: formatResult[0].map(({ mimeType }) => mimeType),
    total,
    totalPages,
    page: currentPage,
    pageSize,
    nextCursor: !sort && currentPage < totalPages ? items.at(-1)?.id ?? null : null,
  };
}

export async function listLegacyLibraryMedia(userId, purpose, byteSize) {
  const [rows] = await getMediaPool().query(
    `SELECT asset_key AS assetKey FROM media_assets
     WHERE ${LIBRARY_SCOPE} AND purpose = ? AND byte_size = ? AND LEFT(asset_key, 7) <> 'sha256_'
     ORDER BY id`,
    [userId, purpose, byteSize]
  );
  return rows;
}

export async function listUserMediaAssets(userId) {
  const pool = getMediaPool();
  const [rows] = await pool.query(
    `SELECT id, asset_key AS assetKey, owner_user_id AS ownerUserId, purpose, storage_provider AS storageProvider,
            file_url AS fileUrl, storage_path AS storagePath, mime_type AS mimeType, byte_size AS byteSize,
            duration_ms AS durationMs, transcript_text AS transcriptText, created_at AS createdAt
     FROM media_assets WHERE owner_user_id = ? ORDER BY id DESC LIMIT 100`,
    [userId]
  );
  return rows;
}

export async function getMediaAssetByKey(assetKey) {
  const pool = getMediaPool();
  const [rows] = await pool.query(
    `SELECT id, asset_key AS assetKey, owner_user_id AS ownerUserId, purpose, storage_provider AS storageProvider,
            file_url AS fileUrl, storage_path AS storagePath, mime_type AS mimeType, byte_size AS byteSize,
            duration_ms AS durationMs, transcript_text AS transcriptText
     FROM media_assets WHERE asset_key = ? LIMIT 1`,
    [assetKey]
  );
  return rows?.[0] || null;
}

export async function registerMediaAsset(userId, payload) {
  const pool = getMediaPool();
  const assetKey = payload.assetKey || `asset_${crypto.randomBytes(12).toString('hex')}`;
  const [res] = await pool.query(
    `INSERT INTO media_assets (asset_key, owner_user_id, purpose, storage_provider, file_url, storage_path, mime_type, byte_size, duration_ms, transcript_text)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      assetKey,
      userId || null,
      payload.purpose || 'user_recording',
      payload.storageProvider || 'local',
      payload.fileUrl,
      payload.storagePath || null,
      payload.mimeType || null,
      Number(payload.byteSize) || 0,
      payload.durationMs ?? null,
      payload.transcriptText || null,
    ]
  );
  return { id: res.insertId, assetKey, fileUrl: payload.fileUrl };
}

export async function registerLibraryMedia(userId, payload) {
  const [result] = await getMediaPool().query(
    `INSERT INTO media_assets (asset_key, owner_user_id, purpose, file_url, storage_path, mime_type,
                              byte_size, duration_ms, transcript_text, original_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [payload.assetKey, userId, payload.purpose, payload.fileUrl, payload.storagePath, payload.mimeType,
      payload.byteSize, payload.durationMs, payload.transcriptText, payload.originalName]
  );
  return { id: result.insertId, ...payload };
}

/**
 * Legacy read-only helper for any older question media written before SSD migration.
 */
export async function getLegacyMediaBlobByKey(assetKey) {
  try {
    const pool = getMediaPool();
    const [rows] = await pool.query(
      `SELECT asset_key AS assetKey, mime_type AS mimeType, byte_size AS byteSize, blob_data AS blobData
       FROM media_blobs WHERE asset_key = ? LIMIT 1`,
      [assetKey]
    );
    return rows?.[0] || null;
  } catch {
    return null;
  }
}
