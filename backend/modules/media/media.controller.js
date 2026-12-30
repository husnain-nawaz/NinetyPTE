import fs from 'node:fs';
import { hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { isMockPreparationFolder, isMockRecordingPath, MOCK_PREPARATION_FOLDER } from '../../shared/mockPreparationStorage.js';
import { isCommunityRecordingShared } from '../ai-evaluation/aiEvaluation.model.js';
import { getDashboardMediaOwnerId } from '../auth/auth.model.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { describeMockPreparationFolders, listMockPreparationFiles, mockRecordingOwner } from '../mock-tests/mockRecordingLibrary.js';
import { listQuestionAttachments, listQuestionMediaReferences } from '../question-bank/questionBank.model.js';
import { isGradingMediaKey } from './managedMediaReference.js';
import { describeMediaStorageFolders, getMediaFileUsage, getMediaStorageIndex, invalidateMediaStorageIndex } from './mediaStorageFolders.js';
import { questionUploadTarget } from './mediaUploadTargets.js';
import { describeUserPracticeFolders, listUserPracticeFiles } from './practiceRecordingLibrary.js';
import {
  isPracticeRecordingPath, isUserPracticeFolder, isVoiceRecordingKey, USER_PRACTICE_FOLDER,
} from './practiceRecordingPaths.js';
import { describeQuestionFileUsage } from './questionMediaUsage.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  ensureMediaLibrarySchema,
  ensureMediaTables,
  listLibraryMedia,
  listUserMediaAssets,
  purgeOwnedLibraryMedia,
  registerMediaAsset,
  restoreOwnedLibraryMedia,
  trashOwnedLibraryMedia,
} from './media.model.js';
import {
  inspectManagedMediaStorage,
  isMovableRecordingPath,
  removeManagedMediaFiles,
  resolveStoredMediaFile,
  saveMediaFileToSsdStorage,
} from './voiceStorage.service.js';

export function sendBufferWithRange(req, res, buffer, mimeType, cacheControl) {
  const total = buffer.length;
  const rangeHeader = req.headers.range;

  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', cacheControl);

  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start < total && end >= start) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', end - start + 1);
        return res.send(buffer.subarray(start, end + 1));
      }
    }
  }

  res.setHeader('Content-Length', total);
  return res.send(buffer);
}

function pipeMedia(stream, res) {
  stream.once('error', (error) => {
    if (res.headersSent) res.destroy(error);
    else {
      res.removeHeader('Content-Length');
      res.removeHeader('Content-Range');
      res.status(404).end();
    }
  });
  res.once('close', () => stream.destroy());
  return stream.pipe(res);
}

async function streamFileWithRange(req, res, fullPath, mimeType, cacheControl) {
  const file = await fs.promises.open(fullPath, 'r');
  try {
    const { size: total } = await file.stat();
    let range;
    const match = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
    res.setHeader('Content-Type', mimeType || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', cacheControl);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start < total && end >= start) {
        range = { start, end };
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      }
    }
    res.setHeader('Content-Length', range ? range.end - range.start + 1 : total);
    if (req.method === 'HEAD') {
      await file.close();
      return res.end();
    }
    return pipeMedia(file.createReadStream(range), res);
  } catch (error) {
    await file.close().catch(() => {});
    throw error;
  }
}

export const getUserMediaList = asyncHandler(async (req, res) => {
  await ensureMediaTables();
  const assets = await listUserMediaAssets(req.user.id);
  return sendSuccess(res, assets, 'Loaded user media asset metadata');
});

export const getMediaLibrary = asyncHandler(async (req, res) => {
  const purpose = String(req.query.purpose || '');
  const browser = req.query.view === 'browser' || req.query.view === 'picker';
  const usage = String(req.query.usage || 'all');
  const countsOnly = req.query.countsOnly === 'true';
  const summaryOnly = req.query.summaryOnly === 'true';
  const storageFolders = req.query.storageFolders === 'true';
  const folder = req.query.folder || '';
  const assetId = Number(req.query.assetId || 0);
  const beforeId = Number(req.query.beforeId || 0);
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.pageSize || 30);
  const days = Number(req.query.days || 0);
  const mimeType = String(req.query.mimeType || '').toLowerCase();
  if (purpose && !['question_audio', 'image', 'video', 'general', 'resource'].includes(purpose)) {
    return sendError(res, 'Choose a valid File Manager collection.', 400);
  }
  const canBrowseLibrary = ['file-manager', 'questions'].some((permission) => hasDashboardPermission(req.user, permission));
  const canSelectPageMedia = ['pages', 'blog', 'puck-editor'].some((permission) => hasDashboardPermission(req.user, permission));
  const canSelectPromoImage = hasDashboardPermission(req.user, 'promotions') && purpose === 'image';
  if (!canBrowseLibrary && !canSelectPromoImage && !(canSelectPageMedia && ['image', 'video'].includes(purpose))) {
    return sendError(res, 'You do not have permission to browse this media.', 403);
  }
  const questionTarget = questionUploadTarget(req.query.scope);
  if (req.query.scope !== undefined && (!canBrowseLibrary || !questionTarget?.purposes.includes(purpose))) {
    return sendError(res, 'Choose a valid question media module, track and type.', 400);
  }
  if (!['all', 'attached', 'unattached'].includes(usage) || !Number.isSafeInteger(assetId) || assetId < 0 || assetId > 0xffffffff) {
    return sendError(res, 'Invalid file or question usage filter.', 400);
  }
  if ((usage !== 'all' || countsOnly) && (!browser || !canBrowseLibrary)) {
    return sendError(res, 'Question usage filters require File Manager or Question Bank access.', 403);
  }
  if (typeof folder !== 'string' || folder.length > 600 || (folder && !folder.startsWith('/'))) {
    return sendError(res, 'Invalid storage folder.', 400);
  }
  if ((storageFolders || folder) && (!browser || !hasDashboardPermission(req.user, 'file-manager'))) {
    return sendError(res, 'Storage folders require File Manager access.', 403);
  }
  if (!Number.isSafeInteger(beforeId) || beforeId < 0) {
    return sendError(res, 'Invalid media page cursor.', 400);
  }
  if (!Number.isSafeInteger(page) || page < 1 || ![12, 24, 30, 48].includes(pageSize)) {
    return sendError(res, 'Invalid library page or page size.', 400);
  }
  if (![0, 7, 30, 90].includes(days) || (mimeType && !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mimeType))) {
    return sendError(res, 'Invalid upload date or file format filter.', 400);
  }
  res.setHeader('Cache-Control', 'private, no-store');
  const practiceFolder = isUserPracticeFolder(folder);
  if (practiceFolder || isMockPreparationFolder(folder)) {
    if (req.user.role !== 'superadmin' || req.query.view !== 'browser') {
      return sendError(res, 'This folder requires ApexPanel administrator access.', 403);
    }
    const listRecordings = practiceFolder ? listUserPracticeFiles : listMockPreparationFiles;
    const result = await listRecordings({
      folder, purpose, page, pageSize, days, mimeType,
      sort: req.query.sort, search: String(req.query.search || '').trim().slice(0, 150),
    });
    return sendSuccess(res, result, 'Loaded recordings');
  }
  const includeStorage = req.query.includeStorage === 'true' && hasDashboardPermission(req.user, 'file-manager');
  const includeGradingMedia = req.user.role === 'superadmin';
  await ensureMediaLibrarySchema();
  const ownerId = await getDashboardMediaOwnerId(req.user);
  const index = storageFolders || (folder && folder !== '/')
    ? await getMediaStorageIndex(ownerId, includeGradingMedia, storageFolders && req.query.refreshStorage === 'true')
    : null;
  if (storageFolders) {
    const description = describeMediaStorageFolders(index);
    if (req.user.role === 'superadmin' && req.query.view === 'browser') {
      const [mocks, practice] = await Promise.all([describeMockPreparationFolders(), describeUserPracticeFolders()]);
      description.folders.find(({ id }) => id === '/media-storage').children.push(MOCK_PREPARATION_FOLDER, USER_PRACTICE_FOLDER);
      description.folders.push(...mocks, ...practice);
    }
    return sendSuccess(res, description, 'Loaded media storage folders');
  }
  const assetIds = index ? [...(index.folders.get(folder)?.assetIds ?? [])] : undefined;
  const questionReferences = !summaryOnly && (usage !== 'all' || countsOnly)
    ? await listQuestionMediaReferences(purpose === 'general' ? '' : purpose) : undefined;
  const result = await listLibraryMedia(ownerId, {
    purpose,
    beforeId,
    page,
    pageSize,
    days,
    mimeType,
    includeStorage,
    includeGradingMedia,
    sort: String(req.query.sort || ''),
    search: String(req.query.search || '').trim().slice(0, 150),
    assetId, assetIds, browser, usage, countsOnly, summaryOnly, questionReferences, questionTarget,
  });
  if (countsOnly) return sendSuccess(res, result, 'Loaded question usage counts');
  if (summaryOnly) return sendSuccess(res, result, 'Loaded media library summary');
  if (includeStorage) result.items = await inspectManagedMediaStorage(result.items);
  if (req.query.includeTrackUsage === 'true' && canBrowseLibrary && result.items.length) {
    const usage = index?.usage ?? await getMediaFileUsage(ownerId, includeGradingMedia);
    const module = /^\/media-storage\/question-media\/([^/]+\/[^/]+)(?:\/|$)/.exec(folder)?.[1];
    result.items = result.items.map((item) => ({ ...item, trackUsage: describeQuestionFileUsage(usage.get(Number(item.id)), module) }));
  }
  if (req.query.includeQuestionUsage === 'true' && canBrowseLibrary) {
    const usage = await listQuestionAttachments(result.items).catch(() => null);
    result.items = result.items.map((item) => ({
      ...item,
      questionAttachments: usage ? usage.get(Number(item.id)) || [] : null,
    }));
  }
  return sendSuccess(res, result, 'Loaded media library');
});

export const getMediaRecycleBin = asyncHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.pageSize || 12);
  if (!Number.isSafeInteger(page) || page < 1 || ![12, 24, 48].includes(pageSize)) {
    return sendError(res, 'Invalid Recycle Bin page or page size.', 400);
  }
  res.setHeader('Cache-Control', 'no-store');
  const ownerId = await getDashboardMediaOwnerId(req.user);
  const result = await listLibraryMedia(ownerId, {
    page, pageSize, browser: true, recycled: true, includeGradingMedia: req.user.role === 'superadmin',
    sort: String(req.query.sort || ''),
    search: String(req.query.search || '').trim().slice(0, 150),
  });
  return sendSuccess(res, result, 'Loaded the File Manager Recycle Bin');
});

const changeMediaLibraryFile = (change, message) => asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 0xffffffff) {
    return sendError(res, 'Invalid media file ID.', 400);
  }

  const ownerId = await getDashboardMediaOwnerId(req.user);
  const result = await change(ownerId, id, req.user.role === 'superadmin');
  if (!result) return sendError(res, 'File Manager could not find this media file.', 404);
  if (result.questionAttachments) {
    return sendError(res, 'Detach the file from its questions before deleting it.', 409, result);
  }

  invalidateMediaStorageIndex(ownerId);
  return sendSuccess(res, result, message);
});

async function findMediaAttachments(asset) {
  const { isMockMediaInUse } = await import('../mock-tests/mockExamMedia.js');
  if (await isMockMediaInUse(asset.fileUrl)) {
    throw Object.assign(new Error('This file is used by a published mock or an ongoing mock attempt.'), { statusCode: 409 });
  }
  const usage = await listQuestionAttachments([asset]);
  return usage.get(Number(asset.id)) || [];
}

export const trashMediaLibraryFile = changeMediaLibraryFile(
  (ownerId, id, includeGradingMedia) => trashOwnedLibraryMedia(ownerId, id, includeGradingMedia, findMediaAttachments),
  'Moved media file to the Recycle Bin',
);

export const restoreMediaLibraryFile = changeMediaLibraryFile(restoreOwnedLibraryMedia, 'Restored media file');

export const purgeMediaLibraryFile = changeMediaLibraryFile(
  (ownerId, id, includeGradingMedia) => purgeOwnedLibraryMedia(ownerId, id, includeGradingMedia, {
    findAttachments: findMediaAttachments, removeFile: removeManagedMediaFiles,
  }),
  'Permanently deleted media file',
);

export const createMediaMetadata = asyncHandler(async (req, res) => {
  const { fileUrl, mimeType, transcriptText } = req.body || {};
  let url;
  try {
    if (typeof fileUrl === 'string' && fileUrl.length <= 512) url = new URL(fileUrl);
  } catch {
    // Invalid or local paths cannot be registered as external metadata.
  }
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href.length > 512) {
    return sendError(res, 'A valid external HTTP or HTTPS media URL is required.', 400);
  }
  await ensureMediaTables();
  const saved = await saveLearningChange(req.user.id, req.learningStartedAt, () => registerMediaAsset(req.user.id, {
    fileUrl: url.href,
    storageProvider: 'external',
    mimeType: typeof mimeType === 'string' ? mimeType.slice(0, 96) : null,
    transcriptText: typeof transcriptText === 'string' ? transcriptText : null,
  }));
  return sendSuccess(res, saved, 'Registered media asset metadata', 201);
});

export const uploadMediaBlob = asyncHandler(async (req, res) => {
  const canUploadAnyMedia = ['file-manager', 'questions'].some((permission) => hasDashboardPermission(req.user, permission));
  const canUploadWebsiteMedia = ['pages', 'blog', 'puck-editor', 'power-seo.edit'].some((permission) => hasDashboardPermission(req.user, permission));
  const canUploadPromotionImage = hasDashboardPermission(req.user, 'promotions') && req.body?.purpose === 'image';
  const canUploadSiteFile = canUploadWebsiteMedia && ['image', 'video'].includes(req.body?.purpose);
  const canUploadGuide = ['image', 'video'].includes(req.body?.purpose) && hasDashboardPermission(req.user, 'dashboard-content');
  const canUploadBannerMedia = ['image', 'video'].includes(req.body?.purpose) && hasDashboardPermission(req.user, 'sidebar-banners');
  if (!canUploadAnyMedia && (req.body?.scope !== undefined || (!canUploadSiteFile && !canUploadPromotionImage && !canUploadGuide && !canUploadBannerMedia))) {
    return sendError(res, 'Your dashboard access allows website media uploads to General only.', 403);
  }
  if (req.body?.gradingOnly === true && req.user.role !== 'superadmin') {
    return sendError(res, 'Administrator access is required to upload grading media.', 403);
  }
  if (!req.body?.dataBase64) {
    return sendError(res, 'dataBase64 is required to upload media.', 400);
  }
  const ownerId = await getDashboardMediaOwnerId(req.user);
  const saved = await saveMediaFileToSsdStorage(ownerId, {
    ...req.body, allowDownloadFallback: canUploadAnyMedia && req.body.allowDownloadFallback === true,
  });
  invalidateMediaStorageIndex(ownerId);
  return sendSuccess(res, saved, saved.reused ? 'Reused existing library file' : 'Saved media to library', saved.reused ? 200 : 201);
});

const handleStreamAsset = (defaultMime, notFoundMessage, isVoiceRoute = false) =>
  asyncHandler(async (req, res) => {
    if (isVoiceRoute) res.set('Cache-Control', 'private, no-store');
    const { assetKey } = req.params;
    if (!/^[a-z0-9_-]{6,96}$/i.test(String(assetKey || ''))) {
      return sendError(res, 'Invalid media asset key.', 400);
    }

    const recovery = res.locals.workspaceRecordingRecovery;
    const found = await resolveStoredMediaFile(assetKey, { recovery });
    if (!found) {
      return sendError(res, notFoundMessage, 404);
    }
    const voiceOwner = /^voice_(\d+)_[a-f0-9]+$/i.exec(assetKey)?.[1];
    const studentRecording = found.meta?.purpose === 'user_recording' || /^voice_/i.test(assetKey);
    if (studentRecording !== isVoiceRoute) return sendError(res, notFoundMessage, 404);
    const gradingOnly = isGradingMediaKey(assetKey);
    if (gradingOnly && (req.user?.role !== 'superadmin' || Number(found.meta?.ownerUserId) !== Number(await getDashboardMediaOwnerId(req.user)))) {
      return sendError(res, notFoundMessage, 404);
    }
    if (isVoiceRoute) {
      const ownerId = Number(found.meta?.ownerUserId || voiceOwner);
      const isOwner = Number.isSafeInteger(ownerId) && ownerId > 0 && Number(req.user?.id) === ownerId;
      const workspaceAccess = res.locals.workspaceRecordingOwner;
      if (workspaceAccess && workspaceAccess !== ownerId) return sendError(res, notFoundMessage, 404);
      const shared = !workspaceAccess && !isOwner && ownerId > 0 && !found.meta?.trashedAt && !isMockRecordingPath(found.meta?.storagePath, assetKey) &&
        await isCommunityRecordingShared(`/api/media/voice/${assetKey}`, ownerId);
      if (!workspaceAccess && !isOwner && !shared) return sendError(res, notFoundMessage, 404);
    }

    const registeredMime = found.meta?.mimeType || '';
    const isVideo = found.meta?.purpose === 'video' && ['video/mp4', 'video/webm'].includes(registeredMime);
    const mimeType = isVideo || /^(?:audio|image)\/[a-z0-9.+-]+$/i.test(registeredMime) ? registeredMime : defaultMime;
    const cacheControl = isVoiceRoute || gradingOnly || found.meta?.trashedAt ? 'private, no-store' : 'public, max-age=86400';
    if (mimeType === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
    }
    if (found.meta?.purpose === 'resource') {
      res.attachment(found.meta.originalName || assetKey);
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
    if (found.fullPath) {
      try {
        return await streamFileWithRange(req, res, found.fullPath, mimeType, cacheControl);
      } catch (error) {
        if (error.code !== 'ENOENT' || !isVoiceRoute ||
            !(found.meta.recordingMovePath || isMovableRecordingPath(found.meta.storagePath, assetKey))) throw error;
        const moved = await resolveStoredMediaFile(assetKey, { recovery });
        if (!moved?.fullPath || moved.meta.ownerUserId !== found.meta.ownerUserId) return sendError(res, notFoundMessage, 404);
        return streamFileWithRange(req, res, moved.fullPath, mimeType, cacheControl);
      }
    }
    if (found.legacyBuffer) {
      return sendBufferWithRange(req, res, found.legacyBuffer, mimeType, cacheControl);
    }
    return sendError(res, notFoundMessage, 404);
  });

/**
 * GET /api/media/file/:assetKey — streams question media from Hostinger SSD with HTTP 206 support.
 */
export const streamMediaBlob = handleStreamAsset('application/octet-stream', 'Media asset not found.');

/**
 * GET /api/media/voice/:assetKey — streams student voice recordings from Hostinger SSD with HTTP 206 support.
 */
export const streamVoiceStorageFile = handleStreamAsset('audio/webm', 'Recorded voice file not found.', true);

const streamLibraryRecording = (loadRecording, notFoundMessage) => asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.user.role !== 'superadmin') return sendError(res, 'This recording requires ApexPanel administrator access.', 403);
  const found = isVoiceRecordingKey(req.params.assetKey) && await loadRecording(req.params);
  if (!found?.fullPath || found.meta.purpose !== 'user_recording' || found.meta.trashedAt) {
    return sendError(res, notFoundMessage, 404);
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const mime = /^audio\/[a-z0-9.+-]+$/i.test(found.meta.mimeType) ? found.meta.mimeType : 'application/octet-stream';
  try {
    return await streamFileWithRange(req, res, found.fullPath, mime, 'private, no-store');
  } catch (error) {
    if (error.code !== 'ENOENT' || res.headersSent) throw error;
    const moved = await loadRecording(req.params);
    if (!moved?.fullPath || moved.fullPath === found.fullPath) return sendError(res, notFoundMessage, 404);
    return streamFileWithRange(req, res, moved.fullPath, mime, 'private, no-store');
  }
});

export const streamMockPreparationRecording = streamLibraryRecording(async ({ attemptId, assetKey }) => {
  const ownerId = await mockRecordingOwner(attemptId, assetKey);
  const found = ownerId && await resolveStoredMediaFile(assetKey);
  return Number(found?.meta?.ownerUserId) === ownerId ? found : null;
}, 'Mock recording not found.');

export const streamUserPracticeRecording = streamLibraryRecording(async ({ assetKey }) => {
  const found = await resolveStoredMediaFile(assetKey);
  return Number(found?.meta?.ownerUserId) > 0 && isPracticeRecordingPath(found?.meta?.storagePath, assetKey) ? found : null;
}, 'Practice recording not found.');
