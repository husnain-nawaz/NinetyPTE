import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureMediaTables, getMediaAssetByKey, registerMediaAsset } from './media.model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const VOICE_STORAGE_ROOT = path.resolve(__dirname, '../../storage/voice-attempts');

function extensionForMime(mimeType = '') {
  const clean = String(mimeType).toLowerCase();
  if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('wav')) return 'wav';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  return 'webm';
}

/**
 * Persists a user's recorded voice file inside `backend/storage/voice-attempts/<YYYY-MM>/`
 * on Hostinger disk storage and records metadata + URL inside `u340392193_npte_media`.
 */
export async function saveUserVoiceAttemptFile(
  userId,
  { audioBase64, mimeType = 'audio/webm', durationSeconds = 0, transcriptText = '' }
) {
  const raw = String(audioBase64 || '').trim();
  if (!raw) return null;

  const dataMatch = /^data:([^;]+);base64,(.+)$/i.exec(raw);
  const resolvedMime = String(mimeType || dataMatch?.[1] || 'audio/webm').split(';')[0].trim();
  const base64Body = dataMatch ? dataMatch[2] : raw;
  const buffer = Buffer.from(base64Body, 'base64');

  if (!buffer.length || buffer.length > 8 * 1024 * 1024) {
    return null;
  }

  await ensureMediaTables();

  const now = new Date();
  const monthFolder = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const dirPath = path.join(VOICE_STORAGE_ROOT, monthFolder);
  fs.mkdirSync(dirPath, { recursive: true });

  const assetKey = `voice_${userId || 'u'}_${crypto.randomBytes(10).toString('hex')}`;
  const ext = extensionForMime(resolvedMime);
  const fileName = `${assetKey}.${ext}`;
  const fullPath = path.join(dirPath, fileName);
  const relativeStoragePath = `${monthFolder}/${fileName}`;

  await fs.promises.writeFile(fullPath, buffer);

  const fileUrl = `/api/media/voice/${assetKey}`;
  const saved = await registerMediaAsset(userId, {
    assetKey,
    purpose: 'user_recording',
    storageProvider: 'local',
    fileUrl,
    storagePath: relativeStoragePath,
    mimeType: resolvedMime,
    byteSize: buffer.length,
    durationMs: Math.max(0, Math.round((Number(durationSeconds) || 0) * 1000)),
    transcriptText: transcriptText || null,
  });

  return {
    id: saved.id,
    assetKey,
    fileUrl,
    storagePath: relativeStoragePath,
    mimeType: resolvedMime,
    byteSize: buffer.length,
  };
}

/**
 * Resolves the stored file metadata + absolute disk path for a recorded voice assetKey.
 */
export async function resolveStoredVoiceFile(assetKey) {
  await ensureMediaTables();
  const meta = await getMediaAssetByKey(assetKey);
  if (!meta || !meta.storagePath) return null;

  const safeRelative = path.normalize(meta.storagePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(VOICE_STORAGE_ROOT, safeRelative);
  if (!fullPath.startsWith(VOICE_STORAGE_ROOT) || !fs.existsSync(fullPath)) {
    return null;
  }

  return { meta, fullPath };
}
