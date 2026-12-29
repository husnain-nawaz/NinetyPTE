import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JOB_RESUME_DIRECTORY } from '../../shared/jobListings.js';
import { isAccountMockRecordingPath, isMockRecordingPath, MOCK_PREPARATION_DIRECTORY, MOCK_PREPARATION_MODES, mockRecordingPath } from '../../shared/mockPreparationStorage.js';
import { getLearningAccessBlock } from '../learning-data/learningDataAccess.js';
import { GRADING_MEDIA_KEY_PREFIX, REGULAR_MEDIA_KEY_PREFIX } from './managedMediaReference.js';
import { isAccountPracticeRecordingPath, isLegacyPracticeRecordingPath, isPracticeRecordingPath, practiceRecordingPath, USER_PRACTICE_DIRECTORY } from './practiceRecordingPaths.js';
import { isQuestionMediaStoragePath } from './questionMediaPaths.js';
import { GENERAL_MEDIA_FOLDER, GENERAL_MEDIA_LIMIT, MEDIA_PURPOSE_LABELS, QUESTION_MEDIA_LIMIT, QUESTION_VIDEO_LIMIT, questionUploadTarget } from './mediaUploadTargets.js';
import { isUploadedMediaFormat } from './mediaUploadFormats.js';
import {
  ensureMediaLibrarySchema,
  ensureMediaTables,
  getLegacyMediaBlobByKey,
  getMediaAssetByKey,
  listLegacyMediaBlobKeys,
  registerLibraryMedia,
  withLibraryAssetForRepair,
  withLibraryMediaPair,
} from './media.model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LEGACY_BACKEND_STORAGE_DIR = path.resolve(__dirname, '../../storage');
export const LEGACY_VOICE_STORAGE_ROOT = path.join(LEGACY_BACKEND_STORAGE_DIR, 'voice-attempts');

const MAX_UPLOAD_BYTES = QUESTION_MEDIA_LIMIT;
const MAX_VIDEO_UPLOAD_BYTES = QUESTION_VIDEO_LIMIT;
const libraryFolders = { image: 'images', video: 'videos', question_audio: 'question-audio' };

function libraryContentHash(ownerId, purpose, buffer) {
  return crypto.createHash('sha256').update(`${ownerId}:${purpose}:`).update(buffer).digest('hex');
}

function libraryStoragePath(purpose, hash, gradingOnly) {
  const key = (gradingOnly ? GRADING_MEDIA_KEY_PREFIX : REGULAR_MEDIA_KEY_PREFIX) + hash;
  return path.posix.join(libraryFolders[purpose], gradingOnly ? 'grading' : '', 'library', hash.slice(0, 2), key);
}

/**
 * Resolves the persistent Hostinger SSD storage root outside the Git deploy/release path on Linux,
 * or `backend/storage` locally on Windows unless `MEDIA_STORAGE_DIR` / `VOICE_STORAGE_DIR` is set.
 */
export function resolveMediaStorageRoot() {
  const explicit = String(process.env.MEDIA_STORAGE_DIR || process.env.VOICE_STORAGE_DIR || '').trim();
  if (explicit) return path.resolve(explicit);
  if (process.platform !== 'win32') {
    return path.join(os.homedir(), 'ninetypte-storage');
  }
  return LEGACY_BACKEND_STORAGE_DIR;
}

export const MEDIA_STORAGE_ROOT = resolveMediaStorageRoot();
export const VOICE_STORAGE_ROOT = path.join(MEDIA_STORAGE_ROOT, 'voice-attempts');
const recordingRoots = new Set([MEDIA_STORAGE_ROOT, VOICE_STORAGE_ROOT, LEGACY_BACKEND_STORAGE_DIR, LEGACY_VOICE_STORAGE_ROOT]);
const historicalRecordingRoots = new Set(recordingRoots);
const historicalVoiceRoot = String(process.env.VOICE_STORAGE_DIR || '').trim();
if (historicalVoiceRoot) historicalRecordingRoots.add(path.resolve(historicalVoiceRoot));
if (process.platform !== 'win32') {
  const historicalMediaRoot = path.join(os.homedir(), 'ninetypte-storage');
  historicalRecordingRoots.add(historicalMediaRoot);
  historicalRecordingRoots.add(path.join(historicalMediaRoot, 'voice-attempts'));
}

export function ensureUserPracticeFolder() {
  return fs.promises.mkdir(path.join(MEDIA_STORAGE_ROOT, USER_PRACTICE_DIRECTORY), { recursive: true, mode: 0o700 });
}

export function ensureMockPreparationFolders() {
  return Promise.all(Object.values(MOCK_PREPARATION_MODES).map((folder) =>
    fs.promises.mkdir(path.join(MEDIA_STORAGE_ROOT, MOCK_PREPARATION_DIRECTORY, folder), { recursive: true })));
}

export async function removeEmptyLegacyImageFolder() {
  const root = path.join(MEDIA_STORAGE_ROOT, libraryFolders.image);
  const stat = await fs.promises.lstat(root).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!stat?.isDirectory()) return;

  const canonicalRoot = path.join(await fs.promises.realpath(MEDIA_STORAGE_ROOT), libraryFolders.image);
  const emptyDirectories = [];
  async function collectEmptyDirectories(directory) {
    if (await fs.promises.realpath(directory) !== directory) return false;
    const entries = await fs.promises.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !await collectEmptyDirectories(path.join(directory, entry.name))) return false;
    }
    emptyDirectories.push(directory);
    return true;
  }

  try {
    if (!await collectEmptyDirectories(canonicalRoot)) return;
    for (const directory of emptyDirectories) {
      if (await fs.promises.realpath(directory) !== directory) return;
      await fs.promises.rmdir(directory);
    }
  } catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'ENOTDIR', 'EEXIST'].includes(error.code)) throw error;
  }
}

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
  if (clean.includes('png')) return 'png';
  if (clean.includes('jpeg') || clean.includes('jpg')) return 'jpg';
  if (clean.includes('webp')) return 'webp';
  if (clean.includes('gif')) return 'gif';
  if (clean.includes('svg')) return 'svg';
  if (clean === 'video/mp4') return 'mp4';
  if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('wav')) return 'wav';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  return 'webm';
}

function decodeBase64Payload(rawData, fallbackMime = 'audio/mpeg', maxBytes = MAX_UPLOAD_BYTES) {
  const raw = String(rawData || '').trim();
  const dataMatch = /^data:([^;]+);base64,(.+)$/i.exec(raw);
  const mimeType = String(fallbackMime || dataMatch?.[1] || 'audio/mpeg').split(';')[0].trim().slice(0, 96);
  const base64Body = dataMatch ? dataMatch[2] : raw;
  const buffer = Buffer.from(base64Body, 'base64');

  if (!buffer.length) {
    const err = new Error('Media payload is empty or invalid base64.');
    err.statusCode = 400;
    throw err;
  }
  if (buffer.length > maxBytes) {
    const err = new Error(`Uploaded file exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`);
    err.statusCode = 413;
    throw err;
  }
  return { buffer, mimeType };
}

/**
 * Persists recorded speaking audio on SSD, with a stable playback URL in MySQL.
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
    mock,
    practice,
  }
) {
  if (!String(audioBase64 || '').trim()) return null;

  const { buffer, mimeType: resolvedMime } = decodeBase64Payload(audioBase64, mimeType);
  if (mock && !isUploadedMediaFormat(buffer, resolvedMime, 'question_audio')) {
    throw Object.assign(new Error('The recording format could not be read. Please record again.'), { statusCode: 400 });
  }
  await ensureMediaTables();

  const now = new Date();
  const monthFolder = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const token = mock
    ? crypto.createHash('sha256').update(`mock:${userId}:${mock.attemptId}:${mock.ordinal}:${resolvedMime}:`).update(buffer).digest('hex').slice(0, 20)
    : crypto.randomBytes(10).toString('hex');
  const assetKey = `voice_${userId || 'u'}_${token}`;
  const ext = extensionForMime(resolvedMime);

  const relativeStoragePath = mock ? mockRecordingPath(mock, assetKey, ext)
    : practice ? practiceRecordingPath({ ...practice, track, skill, taskSlug }, assetKey, ext) : path.posix.join(
    'voice-attempts',
    sanitizeSegment(track, 'academic'),
    sanitizeSegment(skill, 'speaking'),
    sanitizeSegment(taskSlug, 'general'),
    monthFolder,
    `${assetKey}.${ext}`
  );
  const groupedRecording = mock || practice;
  if (!relativeStoragePath || (groupedRecording && !isGroupedRecordingPath(relativeStoragePath, assetKey))) {
    throw new Error('Invalid recording location.');
  }
  const fileName = path.posix.basename(relativeStoragePath);
  const fullPath = path.join(MEDIA_STORAGE_ROOT, relativeStoragePath);
  const fileUrl = `/api/media/voice/${assetKey}`;
  let installed = false;
  const saved = await registerLibraryMedia(userId, {
    assetKey,
    purpose: 'user_recording',
    storageProvider: 'local',
    fileUrl,
    storagePath: relativeStoragePath,
    mimeType: resolvedMime,
    byteSize: buffer.length,
    durationMs: Math.max(0, Math.round((Number(durationSeconds) || 0) * 1000)),
    transcriptText: transcriptText || null,
    originalName: fileName,
  }, async () => {
    if (groupedRecording) await ensureRecordingDirectory(relativeStoragePath);
    else await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
    try {
      const permission = groupedRecording ? 0o600 : undefined;
      const handle = await fs.promises.open(fullPath, 'wx', permission).catch(async (error) => {
        if (!practice || error.code !== 'ENOENT') throw error;
        await ensureRecordingDirectory(relativeStoragePath);
        return fs.promises.open(fullPath, 'wx', permission);
      });
      try {
        await handle.writeFile(buffer);
      } catch (error) {
        await handle.close().catch(() => {});
        await fs.promises.unlink(fullPath).catch(() => {});
        throw error;
      }
      await handle.close();
      installed = true;
    } catch (error) {
      // A disconnected writer can leave the exact file in place before its metadata commits.
      if (!mock || error.code !== 'EEXIST' || !(await fs.promises.lstat(fullPath)).isFile() ||
          !(await fs.promises.readFile(fullPath)).equals(buffer)) throw error;
    }
  }).catch(async error => {
    if (groupedRecording) {
      const existing = await getMediaAssetByKey(assetKey).catch(() => null);
      if (existing?.purpose === 'user_recording' && String(existing.ownerUserId) === String(userId) && Number(existing.learningVisible)) {
        const file = await recordingLocation(registeredMediaPath(existing.storagePath, assetKey), assetKey);
        if (file && (existing.storagePath === relativeStoragePath ||
          (mock && file.stat.size === buffer.length && (await fs.promises.readFile(file.fullPath)).equals(buffer)))) return existing;
      }
      // Retain a successfully installed file for a safe retry if the DB result was ambiguous.
    } else if (installed || error.code !== 'EEXIST') await fs.promises.unlink(fullPath).catch(() => {});
    throw error;
  });

  return {
    id: saved.id,
    assetKey,
    fileUrl,
    storagePath: saved.storagePath,
    mimeType: resolvedMime,
    byteSize: buffer.length,
  };
}

/**
 * Persists uploads once per owner, destination, media type, and file content.
 */
export async function saveMediaFileToSsdStorage(userId, payload = {}) {
  const gradingOnly = payload.gradingOnly === true;
  const target = payload.scope === undefined ? null : questionUploadTarget(payload.scope);
  if (payload.scope !== undefined && (!target || gradingOnly)) {
    throw Object.assign(new Error('Choose a valid question module and track for this upload.'), { statusCode: 400 });
  }
  const general = !target && !gradingOnly;
  const limit = general ? GENERAL_MEDIA_LIMIT - 1 : payload.purpose === 'video' ? MAX_VIDEO_UPLOAD_BYTES : MAX_UPLOAD_BYTES;
  const { buffer, mimeType: decodedMime } = decodeBase64Payload(payload.dataBase64, payload.mimeType || null, limit);
  const mimeType = decodedMime.toLowerCase();
  const inferredPurpose = { image: 'image', audio: 'question_audio', video: 'video' }[mimeType.split('/')[0]];
  const requestedPurpose = payload.purpose ?? inferredPurpose ?? 'resource';
  if (gradingOnly && (requestedPurpose === 'image' || inferredPurpose === 'image')) {
    throw Object.assign(new Error('Upload question images from the Question Bank editor. Private image uploads have been retired.'), { statusCode: 400 });
  }
  const matchesType = gradingOnly ? validLegacyMedia(buffer, mimeType, requestedPurpose) : isUploadedMediaFormat(buffer, mimeType, requestedPurpose);
  const purpose = general && payload.allowDownloadFallback === true && !matchesType ? 'resource' : requestedPurpose;
  if (!Object.hasOwn(MEDIA_PURPOSE_LABELS, purpose) || (!general && purpose === 'resource')) {
    throw Object.assign(new Error('Choose a supported upload type. Other files belong in General.'), { statusCode: 400 });
  }
  if (target && !target.purposes.includes(purpose)) {
    const allowed = target.purposes.map((type) => MEDIA_PURPOSE_LABELS[type]).join(', ');
    throw Object.assign(new Error(`${target.title} accepts ${allowed}. Choose a matching module or upload to General.`), { statusCode: 415 });
  }
  if (!matchesType && purpose !== 'resource') {
    throw Object.assign(new Error('The file contents do not match the selected media type. Choose the correct file or destination.'), { statusCode: 415 });
  }
  await ensureMediaLibrarySchema();

  const folder = target?.folder ?? GENERAL_MEDIA_FOLDER;
  const hash = libraryContentHash(userId, gradingOnly ? purpose : `${folder}/${purpose}`, buffer);
  const assetKey = (gradingOnly ? GRADING_MEDIA_KEY_PREFIX : target ? 'qmedia_' : 'general_') + hash;
  const storagePath = gradingOnly ? libraryStoragePath(purpose, hash, true) : `${folder}/${MEDIA_PURPOSE_LABELS[purpose]}/${assetKey}`;
  const existing = await getMediaAssetByKey(assetKey);
  if (existing && (Number(existing.ownerUserId) !== Number(userId) || existing.purpose !== purpose || existing.storagePath !== storagePath)) {
    const error = new Error('The library file could not be matched to this account.');
    error.statusCode = 409;
    throw error;
  }
  assertLibraryUploadAvailable(existing);
  if (target && !existing) {
    const legacyKey = REGULAR_MEDIA_KEY_PREFIX + libraryContentHash(userId, purpose, buffer);
    const legacy = await getMediaAssetByKey(legacyKey);
    if (legacy?.storagePath === `${folder}/${MEDIA_PURPOSE_LABELS[purpose]}/${legacyKey}` &&
        Number(legacy.ownerUserId) === Number(userId) && legacy.purpose === purpose) {
      assertLibraryUploadAvailable(legacy);
      const { localFile } = await resolveManagedMediaLocation(legacy);
      if (localFile) return libraryUploadResult(legacy, true);
    }
  }
  const stored = existing ? await resolveManagedMediaLocation(existing) : null;
  if (stored?.localFile) return finishLibraryUpload(existing, true);
  if (existing) {
    const repairedPath = await withLibraryAssetForRepair(userId, existing.id, async (asset) => {
      assertLibraryUploadAvailable(asset);
      const location = await resolveManagedMediaLocation(asset);
      if (asset.storageProvider !== 'local' || !location.mediaPath) {
        throw Object.assign(new Error('The existing media storage location is unavailable.'), { statusCode: 409 });
      }
      if (!location.localFile) await installLibraryFile(location.mediaPath, buffer);
      return location.mediaPath;
    });
    if (!repairedPath) throw Object.assign(new Error('The file was removed. Try uploading it again.'), { statusCode: 409 });
    return finishLibraryUpload({ ...existing, storagePath: repairedPath }, true);
  }
  let saved;
  let reused = false;
  try {
    saved = await registerLibraryMedia(userId, {
      assetKey,
      purpose,
      fileUrl: `/api/media/file/${assetKey}`,
      storagePath,
      mimeType: purpose === 'resource' ? 'application/octet-stream' : mimeType,
      byteSize: buffer.length,
      durationMs: payload.durationMs ?? null,
      transcriptText: payload.transcriptText || null,
      originalName: String(payload.originalName || '').split(/[\\/]/).at(-1).replace(/\p{Cc}/gu, '').trim().slice(0, 255) || null,
    }, () => installLibraryFile(storagePath, buffer));
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    saved = await getMediaAssetByKey(assetKey);
    if (!saved) throw error;
    reused = true;
  }
  return finishLibraryUpload(saved, reused);
}

async function installLibraryFile(storagePath, buffer) {
  const fullPath = path.join(MEDIA_STORAGE_ROOT, storagePath);
  const tempPath = `${fullPath}.${crypto.randomUUID()}.tmp`;
  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  try {
    await fs.promises.writeFile(tempPath, buffer, { flag: 'wx' });
    // Concurrent uploads may already have installed the same immutable file.
    await fs.promises.link(tempPath, fullPath).catch(async (error) => {
      if (error.code === 'EEXIST') return;
      if (!isUnsupportedHardLink(error)) throw error;
      await fs.promises.rename(tempPath, fullPath);
    });
  } finally {
    await fs.promises.unlink(tempPath).catch(() => {});
  }
}

function validLegacyMedia(buffer, mimeType, purpose) {
  if (purpose === 'image') return mimeType.startsWith('image/');
  if (purpose === 'question_audio') return mimeType.startsWith('audio/');
  if (mimeType === 'video/mp4') return buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp';
  return mimeType === 'video/webm' && buffer.length >= 4 && buffer.readUInt32BE(0) === 0x1a45dfa3;
}

function libraryUploadResult(asset, reused) {
  const { id, assetKey, fileUrl, storagePath, byteSize, mimeType } = asset;
  return { id, assetKey, fileUrl, storagePath, byteSize, mimeType, reused };
}

function assertLibraryUploadAvailable(asset) {
  if (asset?.trashedAt) {
    const message = asset.purgeStartedAt
      ? 'Permanent deletion of this file is in progress. Finish deleting it before uploading it again.'
      : 'This file is in the Recycle Bin. Restore it before uploading it again.';
    throw Object.assign(new Error(message), { statusCode: 409 });
  }
}

async function finishLibraryUpload(asset, reused) {
  assertLibraryUploadAvailable(asset);
  try {
    await consolidateLibraryMediaPair(asset.assetKey, { apply: true });
  } catch (error) {
    console.error('[Media storage] Could not consolidate upload copies:', error.code || error.message);
  }
  return libraryUploadResult(asset, reused);
}

function registeredMediaPath(storagePath, assetKey) {
  if (typeof storagePath !== 'string' || !storagePath) return null;
  const relative = storagePath.replaceAll('\\', '/');
  if (path.isAbsolute(relative) || relative.includes(':') || relative.split('/').includes('..') ||
      (path.parse(relative).name !== assetKey && !isGroupedRecordingPath(relative, assetKey))) return null;
  return relative;
}

const managedStorageRoots = new Set([MEDIA_STORAGE_ROOT, LEGACY_BACKEND_STORAGE_DIR]);
const privateStorageFolders = new Set(['voice-attempts', 'question-bank-updates', JOB_RESUME_DIRECTORY,
  MOCK_PREPARATION_DIRECTORY.toLowerCase(), USER_PRACTICE_DIRECTORY.toLowerCase()]);

function isGroupedRecordingPath(relative, assetKey) {
  return isMockRecordingPath(relative, assetKey) || isPracticeRecordingPath(relative, assetKey);
}

export function isMovableRecordingPath(relative, assetKey) {
  return isGroupedRecordingPath(relative, assetKey) || isLegacyPracticeRecordingPath(relative, assetKey);
}

export function isRecordingStorageMove(previous, destination, assetKey) {
  if (previous === destination) return false;
  if (isLegacyPracticeRecordingPath(previous, assetKey)) return isGroupedRecordingPath(destination, assetKey);
  return (isPracticeRecordingPath(previous, assetKey) && !isAccountPracticeRecordingPath(previous, assetKey) &&
      isAccountPracticeRecordingPath(destination, assetKey)) ||
    (isMockRecordingPath(previous, assetKey) && !isAccountMockRecordingPath(previous, assetKey) &&
      isAccountMockRecordingPath(destination, assetKey));
}

async function ensureRecordingDirectory(relative) {
  const directory = path.dirname(path.join(MEDIA_STORAGE_ROOT, relative));
  await fs.promises.mkdir(directory, { recursive: true, mode: 0o700 });
  const [root, canonical] = await Promise.all([fs.promises.realpath(MEDIA_STORAGE_ROOT), fs.promises.realpath(directory)]);
  if (path.relative(root, canonical).split(path.sep).join('/') !== path.posix.dirname(relative)) {
    throw new Error('The recording storage path has changed.');
  }
  return directory;
}

function isManagedPath(relative) {
  return relative && relative.split('/').every((segment) => segment && segment !== '.') &&
    !privateStorageFolders.has(relative.split('/')[0].toLowerCase());
}

async function resolveLocalMediaFile(relative, assetKey, roots, { strict = false } = {}) {
  if (!relative) return null;
  for (const root of roots) {
    try {
      const filePath = await fs.promises.realpath(path.resolve(root, relative));
      const canonicalRoot = await fs.promises.realpath(root);
      const fromRoot = path.relative(canonicalRoot, filePath);
      const canonicalRelative = fromRoot.split(path.sep).join('/');
      const grouped = isGroupedRecordingPath(relative, assetKey);
      if (!fromRoot || path.isAbsolute(fromRoot) || fromRoot.startsWith(`..${path.sep}`) || fromRoot === '..' ||
          fromRoot.split(path.sep)[0].toLowerCase() === JOB_RESUME_DIRECTORY ||
          (grouped ? canonicalRelative !== relative : path.parse(filePath).name !== assetKey)) continue;
      const stat = await fs.promises.stat(filePath);
      if (stat.isFile()) return { fullPath: filePath, relativePath: fromRoot.split(path.sep).join('/'), root, stat };
    } catch (error) {
      if (strict && error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
      // Try the next configured or legacy media directory.
    }
  }
  return null;
}

export async function resolveManagedMediaLocation({ storageProvider, storagePath, assetKey }) {
  const registeredPath = registeredMediaPath(storagePath, assetKey);
  const mediaPath = isManagedPath(registeredPath) ? registeredPath : null;
  const file = storageProvider === 'local' ? await resolveLocalMediaFile(mediaPath, assetKey, managedStorageRoots) : null;
  return { mediaPath, localFile: file && isManagedPath(file.relativePath) ? file : null };
}

function isUnsupportedHardLink(error) {
  return ['EXDEV', 'ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'EMLINK'].includes(error.code);
}

function sameFile(left, right) {
  return left.ino !== 0n && left.dev === right.dev && left.ino === right.ino;
}

export async function consolidateLibraryMediaPair(assetKey, { apply = false } = {}) {
  const hash = /^(?:grading_|sha256_)([a-f0-9]{64})$/.exec(assetKey)?.[1];
  if (!hash) return { status: 'unmatched' };
  const gradingKey = GRADING_MEDIA_KEY_PREFIX + hash;
  const regularKey = REGULAR_MEDIA_KEY_PREFIX + hash;
  return withLibraryMediaPair([gradingKey, regularKey], apply, async (rows) => {
    if (rows.length !== 2) return { status: 'unmatched' };
    const grading = rows.find((row) => row.assetKey === gradingKey);
    const regular = rows.find((row) => row.assetKey === regularKey);
    if (!grading || !regular) return { status: 'different-metadata' };
    const { purpose } = regular;
    const owner = Number(regular.ownerUserId);
    const size = Number(regular.byteSize);
    if (!Object.hasOwn(libraryFolders, purpose) || !Number.isSafeInteger(owner) || owner < 1 ||
        !Number.isSafeInteger(size) || size < 1 || size > (purpose === 'video' ? MAX_VIDEO_UPLOAD_BYTES : MAX_UPLOAD_BYTES) ||
        Number(grading.ownerUserId) !== owner || grading.purpose !== purpose || Number(grading.byteSize) !== size ||
        [grading, regular].some((row) => row.storageProvider !== 'local' || row.fileUrl !== `/api/media/file/${row.assetKey}`) ||
        grading.storagePath !== libraryStoragePath(purpose, hash, true) ||
        (regular.storagePath !== libraryStoragePath(purpose, hash, false) &&
          !isQuestionMediaStoragePath(regular.storagePath, purpose, regular.assetKey))) {
      return { status: 'different-metadata' };
    }

    const [draft, published] = await Promise.all([grading, regular].map(resolveManagedMediaLocation));
    if (!draft.localFile || !published.localFile) return { status: 'missing-file' };
    const draftPath = draft.localFile.fullPath;
    const publishedPath = published.localFile.fullPath;
    const statFile = (file) => fs.promises.lstat(file, { bigint: true });
    const [draftStat, publishedStat] = await Promise.all([statFile(draftPath), statFile(publishedPath)]);
    if (draft.localFile.root !== published.localFile.root || draftStat.dev !== publishedStat.dev ||
        draftStat.uid !== publishedStat.uid || draftStat.gid !== publishedStat.gid || draftStat.mode !== publishedStat.mode ||
        !draftStat.isFile() || !publishedStat.isFile() || !draftStat.ino || !publishedStat.ino) {
      return { status: 'different-filesystem' };
    }
    if (draftStat.size !== BigInt(size) || publishedStat.size !== BigInt(size)) return { status: 'different-content' };
    if (sameFile(draftStat, publishedStat)) return { status: 'already-shared' };

    const [draftBytes, publishedBytes] = await Promise.all([draftPath, publishedPath].map((file) => fs.promises.readFile(file)));
    if (!draftBytes.equals(publishedBytes) || libraryContentHash(owner, purpose, publishedBytes) !== hash) {
      return { status: 'different-content' };
    }
    const reclaimable = draftStat.nlink === 1n ? size : 0;
    if (!apply) return { status: 'eligible', bytes: reclaimable };

    // Replace only the duplicate pathname atomically. Both media URLs and their access rules
    // still use their original asset records, and either pathname can be removed independently.
    const temporaryLink = `${draftPath}.${crypto.randomUUID()}.link`;
    let linked = false;
    try {
      await fs.promises.link(publishedPath, temporaryLink);
      linked = true;
      const [currentDraft, currentRegular, staged] = await Promise.all([draftPath, publishedPath, temporaryLink].map(statFile));
      if (!sameFile(draftStat, currentDraft) || !sameFile(publishedStat, currentRegular) || !sameFile(publishedStat, staged)) {
        return { status: 'changed-file' };
      }
      await fs.promises.rename(temporaryLink, draftPath);
      return { status: 'consolidated', bytes: reclaimable };
    } catch (error) {
      if (isUnsupportedHardLink(error)) return { status: 'unsupported-filesystem' };
      throw error;
    } finally {
      if (linked) {
        await fs.promises.unlink(temporaryLink).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }
    }
  });
}

export async function inspectManagedMediaStorage(assets) {
  const inspected = await Promise.all(assets.map(async ({ storageProvider, storagePath, ...asset }) => {
    const { mediaPath, localFile } = await resolveManagedMediaLocation({ storageProvider, storagePath, assetKey: asset.assetKey });
    const localStorage = localFile ? {
      source: localFile.root === MEDIA_STORAGE_ROOT ? 'media-storage' : 'legacy-filesystem',
      status: 'available',
      relativePath: localFile.relativePath,
      byteSize: localFile.stat.size,
      modifiedAt: localFile.stat.mtime.toISOString(),
    } : null;
    return { asset, localStorage, mediaPath, storageProvider };
  }));

  const unresolved = inspected.filter(({ localStorage }) => !localStorage);
  const legacyKeys = await listLegacyMediaBlobKeys(unresolved.map(({ asset }) => asset.assetKey)).catch(() => null);
  return inspected.map(({ asset, localStorage, mediaPath, storageProvider }) => ({
    ...asset,
    storage: localStorage || (legacyKeys?.has(asset.assetKey) ? {
      source: 'mysql-legacy',
      status: 'available',
      relativePath: null,
    } : {
      source: 'unverified',
      status: legacyKeys && storageProvider === 'local' ? 'unavailable' : 'unverified',
      relativePath: mediaPath,
      registeredProvider: storageProvider,
    }),
  }));
}

export async function removeManagedMediaFiles({ storageProvider, storagePath, assetKey }) {
  if (storageProvider !== 'local' || !storagePath) return;
  const relative = registeredMediaPath(storagePath, assetKey);
  if (!isManagedPath(relative)) throw new Error('The registered media storage path cannot be removed safely.');
  await unlinkStoredMedia(relative, assetKey);
}

function registeredRecordingRoots(relative, assetKey) {
  if (isGroupedRecordingPath(relative, assetKey)) return managedStorageRoots;
  return isLegacyPracticeRecordingPath(relative, assetKey) ? historicalRecordingRoots : recordingRoots;
}

function recordingLocation(relative, assetKey) {
  return resolveLocalMediaFile(relative, assetKey, registeredRecordingRoots(relative, assetKey));
}

async function sameRecordingContent(first, second) {
  const [left, right] = await Promise.all([first, second].map((file) => fs.promises.stat(file, { bigint: true })));
  if (sameFile(left, right)) return true;
  if (left.size !== right.size || left.size > BigInt(MAX_UPLOAD_BYTES)) return false;
  const [before, after] = await Promise.all([first, second].map((file) => fs.promises.readFile(file)));
  return before.equals(after);
}

export async function installRecordingMove(assetKey, legacyPath, destination, byteSize) {
  const previousPath = registeredMediaPath(legacyPath, assetKey);
  if (!isRecordingStorageMove(previousPath, destination, assetKey)) {
    throw new Error('Invalid recording move.');
  }
  const oldFile = await recordingLocation(previousPath, assetKey);
  if (!oldFile) {
    const existing = await resolveLocalMediaFile(destination, assetKey, [MEDIA_STORAGE_ROOT]);
    return Boolean(existing && existing.stat.size === Number(byteSize));
  }
  if (oldFile.relativePath !== previousPath || oldFile.stat.size !== Number(byteSize)) return false;
  const directory = await ensureRecordingDirectory(destination);
  const target = path.join(directory, path.posix.basename(destination));
  const existingMatches = async () => {
    const existing = await resolveLocalMediaFile(destination, assetKey, [MEDIA_STORAGE_ROOT]);
    return Boolean(existing && await sameRecordingContent(oldFile.fullPath, existing.fullPath));
  };
  try {
    await fs.promises.link(oldFile.fullPath, target);
  } catch (error) {
    if (error.code === 'EEXIST') return existingMatches();
    if (!isUnsupportedHardLink(error)) throw error;
    const staging = target + '.moving';
    await fs.promises.unlink(staging).catch((failure) => { if (failure.code !== 'ENOENT') throw failure; });
    try {
      await fs.promises.copyFile(oldFile.fullPath, staging, fs.constants.COPYFILE_EXCL);
      await fs.promises.chmod(staging, 0o600);
      const existing = await fs.promises.lstat(target).catch((failure) => {
        if (failure.code !== 'ENOENT') throw failure;
        return null;
      });
      if (existing) return existingMatches();
      await fs.promises.rename(staging, target);
    } finally {
      await fs.promises.unlink(staging).catch((failure) => { if (failure.code !== 'ENOENT') throw failure; });
    }
  }
  return true;
}

export async function removeMovedRecording(assetKey, destination, legacyPath) {
  const previousPath = registeredMediaPath(legacyPath, assetKey);
  if (!isRecordingStorageMove(previousPath, destination, assetKey)) {
    throw new Error('Invalid recording cleanup.');
  }
  const current = await recordingLocation(destination, assetKey);
  const previous = await recordingLocation(previousPath, assetKey);
  if (!current) return false;
  if (!previous) return true;
  if (previous.relativePath !== previousPath || !await sameRecordingContent(current.fullPath, previous.fullPath)) return false;
  await fs.promises.unlink(previous.fullPath);
  const canonicalRoot = await fs.promises.realpath(previous.root);
  const grouped = isGroupedRecordingPath(previousPath, assetKey);
  const root = grouped ? path.join(canonicalRoot, previousPath.split('/')[0])
    : path.basename(canonicalRoot) === 'voice-attempts' ? canonicalRoot : path.join(canonicalRoot, 'voice-attempts');
  await pruneRecordingFolders(path.dirname(previous.fullPath), root, { removeRoot: !grouped });
  return true;
}

async function pruneRecordingFolders(directory, root, { removeRoot = false } = {}) {
  const relative = path.relative(root, directory);
  if (path.isAbsolute(relative) || relative.split(path.sep).includes('..')) return;
  while (directory !== root || removeRoot) {
    try {
      if (await fs.promises.realpath(directory) !== directory) return;
      await fs.promises.rmdir(directory);
    } catch (error) {
      if (['ENOTEMPTY', 'EEXIST', 'EACCES', 'EPERM'].includes(error.code)) return;
      if (error.code !== 'ENOENT') throw error;
    }
    if (directory === root) return;
    directory = path.dirname(directory);
  }
}

export async function removeUserVoiceFiles({ storageProvider, storagePath, recordingMovePath, assetKey }) {
  if (storageProvider !== 'local' || !storagePath) return;
  for (const stored of [storagePath, recordingMovePath].filter(Boolean)) {
    const relative = registeredMediaPath(stored, assetKey);
    if (!relative || !/^voice_\d+_[a-f0-9]{20}$/.test(assetKey) ||
        relative.split('/').some(segment => !segment || segment === '.')) throw new Error('Invalid registered recording path.');
    await unlinkStoredMedia(relative, assetKey, registeredRecordingRoots(relative, assetKey));
    if (isGroupedRecordingPath(relative, assetKey)) {
      for (const root of managedStorageRoots) {
        const staging = path.join(root, relative + '.moving');
        const directory = path.dirname(staging);
        try {
          const canonicalRoot = await fs.promises.realpath(root);
          if (path.relative(canonicalRoot, await fs.promises.realpath(directory)).split(path.sep).join('/') !== path.posix.dirname(relative)) continue;
          if (recordingMovePath) {
            await fs.promises.unlink(staging).catch((error) => { if (error.code !== 'ENOENT') throw error; });
          }
          await pruneRecordingFolders(path.join(canonicalRoot, path.posix.dirname(relative)), path.join(canonicalRoot, relative.split('/')[0]));
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    }
  }
}

async function unlinkStoredMedia(relative, assetKey, roots = managedStorageRoots) {
  for (const root of roots) {
    const file = await resolveLocalMediaFile(relative, assetKey, [root], { strict: true });
    if (!file) continue;
    if (file.relativePath !== relative) throw new Error('The registered media storage path has changed.');
    await fs.promises.unlink(file.fullPath).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

/**
 * Resolves any stored voice recording or question media file from Hostinger SSD storage,
 * transparently migrating older pre-SSD `media_blobs` rows onto SSD on read if encountered.
 */
export async function resolveStoredMediaFile(assetKey, { recovery, retryMoved = true } = {}) {
  const meta = await getMediaAssetByKey(assetKey);
  if (meta?.purgeStartedAt || (!meta && /^voice_\d+_/.test(assetKey))) return null;
  if (recovery) {
    if (meta?.purpose !== 'user_recording' || String(meta.learningResetId) !== recovery.resetId) return null;
    if (!Number(meta.learningWithinRetention) && !(recovery.retainUntil > new Date())) return null;
  } else if (meta?.purpose === 'user_recording' &&
    (!Number(meta.learningVisible) || (meta.ownerUserId && await getLearningAccessBlock(meta.ownerUserId)))) return null;

  if (meta?.storageProvider === 'local' && meta.storagePath) {
    const paths = isRecordingStorageMove(meta.recordingMovePath, meta.storagePath, assetKey)
      ? [meta.storagePath, meta.recordingMovePath] : [meta.storagePath];
    for (const stored of paths) {
      const localFile = await recordingLocation(registeredMediaPath(stored, assetKey), assetKey);
      if (localFile) return { meta, fullPath: localFile.fullPath, legacyBuffer: null };
    }
    if (retryMoved && meta.purpose === 'user_recording' && isMovableRecordingPath(meta.storagePath, assetKey)) {
      const latest = await getMediaAssetByKey(assetKey);
      if (latest?.storagePath && latest.storagePath !== meta.storagePath) {
        return resolveStoredMediaFile(assetKey, { recovery, retryMoved: false });
      }
    }
  }

  // Legacy migration fallback ONLY for older question media rows created prior to SSD-only switch
  const legacyBlob = await getLegacyMediaBlobByKey(assetKey);
  if (legacyBlob?.blobData) {
    const legacyBuffer = Buffer.isBuffer(legacyBlob.blobData)
      ? legacyBlob.blobData
      : Buffer.from(legacyBlob.blobData);
    return {
      meta: meta || { assetKey, mimeType: legacyBlob.mimeType || 'application/octet-stream' },
      fullPath: null,
      legacyBuffer,
    };
  }

  return null;
}

export const resolveStoredVoiceFile = resolveStoredMediaFile;
