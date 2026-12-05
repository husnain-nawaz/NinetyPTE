import crypto from 'node:crypto';
import { getPool } from '../../config/database.js';

const getMediaPool = () => getPool('media');
const MAX_UPLOAD_BYTES = 7 * 1024 * 1024; // 7 MB limit for audio/image uploads

/**
 * Ensures media asset metadata and binary blob storage tables exist in `u340392193_npte_media`.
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

  await pool.query(`
    CREATE TABLE IF NOT EXISTS media_blobs (
      asset_key VARCHAR(96) NOT NULL PRIMARY KEY,
      mime_type VARCHAR(96) NOT NULL DEFAULT 'audio/mpeg',
      byte_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
      blob_data LONGBLOB NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function listUserMediaAssets(userId) {
  const pool = getMediaPool();
  const [rows] = await pool.query(
    `SELECT id, asset_key AS assetKey, owner_user_id AS ownerUserId, purpose, storage_provider AS storageProvider,
            file_url AS fileUrl, mime_type AS mimeType, byte_size AS byteSize,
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

/**
 * Stores a base64 audio or image binary safely inside `u340392193_npte_media`
 * and returns a streamable `/api/media/file/:assetKey` URL.
 */
export async function saveUploadedMediaBlob(userId, payload = {}) {
  const rawData = String(payload.dataBase64 || '');
  const match = /^data:([^;]+);base64,(.+)$/i.exec(rawData);
  const mimeType = String(payload.mimeType || match?.[1] || 'audio/mpeg').trim().slice(0, 96);
  const base64Body = match ? match[2] : rawData;
  const buffer = Buffer.from(base64Body, 'base64');

  if (!buffer.length) {
    const err = new Error('Uploaded file payload is empty or invalid base64.');
    err.statusCode = 400;
    throw err;
  }

  if (buffer.length > MAX_UPLOAD_BYTES) {
    const err = new Error('Uploaded media file exceeds the 7 MB limit.');
    err.statusCode = 413;
    throw err;
  }

  const assetKey = `qmedia_${crypto.randomBytes(12).toString('hex')}`;
  const fileUrl = `/api/media/file/${assetKey}`;
  const pool = getMediaPool();

  await pool.query(
    `INSERT INTO media_blobs (asset_key, mime_type, byte_size, blob_data) VALUES (?, ?, ?, ?)`,
    [assetKey, mimeType, buffer.length, buffer]
  );

  const meta = await registerMediaAsset(userId, {
    assetKey,
    purpose: payload.purpose || (mimeType.startsWith('image/') ? 'image' : 'question_audio'),
    storageProvider: 'local',
    fileUrl,
    mimeType,
    byteSize: buffer.length,
    durationMs: payload.durationMs ?? null,
    transcriptText: payload.transcriptText || null,
  });

  return {
    id: meta.id,
    assetKey,
    fileUrl,
    mimeType,
    byteSize: buffer.length,
  };
}

export async function saveMediaBlobRecord({ assetKey, mimeType = 'audio/webm', buffer }) {
  const pool = getMediaPool();
  const safeMime = String(mimeType || 'audio/webm').trim().slice(0, 96);
  await pool.query(
    `INSERT INTO media_blobs (asset_key, mime_type, byte_size, blob_data)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       mime_type = VALUES(mime_type),
       byte_size = VALUES(byte_size),
       blob_data = VALUES(blob_data)`,
    [assetKey, safeMime, buffer.length, buffer]
  );
}

export async function getMediaBlobByKey(assetKey) {
  const pool = getMediaPool();
  const [rows] = await pool.query(
    `SELECT asset_key AS assetKey, mime_type AS mimeType, byte_size AS byteSize, blob_data AS blobData
     FROM media_blobs WHERE asset_key = ? LIMIT 1`,
    [assetKey]
  );
  return rows?.[0] || null;
}
