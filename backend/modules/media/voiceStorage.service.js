import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureMediaTables,
  getMediaAssetByKey,
  getMediaBlobByKey,
  registerMediaAsset,
  saveMediaBlobRecord,
} from './media.model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LEGACY_VOICE_STORAGE_ROOT = path.resolve(__dirname, '../../storage/voice-attempts');

/**
 * Resolves a persistent Hostinger storage folder outside the Git deploy/release directory on Linux,
 * keeping explicit `VOICE_STORAGE_DIR` or `backend/storage/voice-attempts` locally on Windows.
 */
export function resolveVoiceStorageRoot() {
  const configured = String(process.env.VOICE_STORAGE_DIR || '').trim();
  if (configured) return path.resolve(configured);
  if (process.platform !== 'win32') {
    return path.join(os.homedir(), 'ninetypte-storage', 'voice-attempts');
  }
  return LEGACY_VOICE_STORAGE_ROOT;
}

export const VOICE_STORAGE_ROOT = resolveVoiceStorageRoot();

function sanitizeSegment(raw = '', fallback = 'general') {
  const clean = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || fallback;
}

function extensionForMime(mimeType = '') {
  const clean = String(mimeType).toLowerCase();
  if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('wav')) return 'wav';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  return 'webm';
}

/**
 * Persists a user's recorded voice file BOTH into a separated folder on Hostinger storage
 * (`<track>/<skill>/<taskSlug>/<YYYY-MM>/`) AND as a durable binary backup inside `u340392193_npte_media.media_blobs`.
 */
export async function saveUserVoiceAttemptFile(
  userId,
  {
    audioBase64,
    mimeType = 'audio/webm',
    durationSeconds = 0,
    transcriptText = '',
    track = 'academic',
    skill = 'speaking',
    taskSlug = 'read-aloud',
  }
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
  const subFolder = path.posix.join(
    sanitizeSegment(track, 'academic'),
    sanitizeSegment(skill, 'speaking'),
    sanitizeSegment(taskSlug, 'general'),
    monthFolder
  );

  const assetKey = `voice_${userId || 'u'}_${crypto.randomBytes(10).toString('hex')}`;
  const ext = extensionForMime(resolvedMime);
  const fileName = `${assetKey}.${ext}`;
  const relativeStoragePath = `${subFolder}/${fileName}`;
  const dirPath = path.join(VOICE_STORAGE_ROOT, subFolder);
  const fullPath = path.join(dirPath, fileName);

  // Save physical file into separated persistent storage folder (best-effort if filesystem is read-only)
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    await fs.promises.writeFile(fullPath, buffer);
  } catch {
    // Database blob persistence below still ensures 100% durability
  }

  const fileUrl = `/api/media/voice/${assetKey}`;
  await saveMediaBlobRecord({ assetKey, mimeType: resolvedMime, buffer });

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
 * Resolves a recorded voice asset from Hostinger disk storage (primary or legacy folder),
 * automatically recovering from `u340392193_npte_media.media_blobs` and re-warming disk if missing.
 */
export async function resolveStoredVoiceFile(assetKey) {
  await ensureMediaTables();
  const meta = await getMediaAssetByKey(assetKey);

  if (meta?.storagePath) {
    const safeRelative = path.normalize(meta.storagePath).replace(/^(\.\.(\/|\\|$))+/, '');
    for (const rootDir of [VOICE_STORAGE_ROOT, LEGACY_VOICE_STORAGE_ROOT]) {
      const candidatePath = path.join(rootDir, safeRelative);
      if (candidatePath.startsWith(rootDir) && fs.existsSync(candidatePath)) {
        return { meta, fullPath: candidatePath, blobBuffer: null };
      }
    }
  }

  // Fallback to durable MySQL media_blobs backup (survives Hostinger redeploys and cross-host access)
  const blob = await getMediaBlobByKey(assetKey);
  if (blob?.blobData) {
    const blobBuffer = Buffer.isBuffer(blob.blobData) ? blob.blobData : Buffer.from(blob.blobData);
    if (meta?.storagePath) {
      try {
        const safeRelative = path.normalize(meta.storagePath).replace(/^(\.\.(\/|\\|$))+/, '');
        const restorePath = path.join(VOICE_STORAGE_ROOT, safeRelative);
        if (restorePath.startsWith(VOICE_STORAGE_ROOT)) {
          fs.mkdirSync(path.dirname(restorePath), { recursive: true });
          fs.promises.writeFile(restorePath, blobBuffer).catch(() => {});
        }
      } catch {
        // Non-fatal cache warm failure
      }
    }
    return {
      meta: meta || { assetKey, mimeType: blob.mimeType || 'audio/webm' },
      fullPath: null,
      blobBuffer,
    };
  }

  return null;
}
