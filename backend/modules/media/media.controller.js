import fs from 'node:fs';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  ensureMediaLibrarySchema,
  ensureMediaTables,
  listLibraryMedia,
  listUserMediaAssets,
  registerMediaAsset,
} from './media.model.js';
import {
  resolveStoredMediaFile,
  saveMediaFileToSsdStorage,
} from './voiceStorage.service.js';

function sendBufferWithRange(req, res, buffer, mimeType) {
  const total = buffer.length;
  const rangeHeader = req.headers.range;

  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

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

async function streamFileWithRange(req, res, fullPath, mimeType) {
  const stat = await fs.promises.stat(fullPath);
  const total = stat.size;
  const rangeHeader = req.headers.range;

  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start < total && end >= start) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', end - start + 1);
        return fs.createReadStream(fullPath, { start, end }).pipe(res);
      }
    }
  }

  res.setHeader('Content-Length', total);
  return fs.createReadStream(fullPath).pipe(res);
}

export const getUserMediaList = asyncHandler(async (req, res) => {
  await ensureMediaTables();
  const assets = await listUserMediaAssets(req.user.id);
  return sendSuccess(res, assets, 'Loaded user media asset metadata');
});

export const getMediaLibrary = asyncHandler(async (req, res) => {
  const purpose = String(req.query.purpose || '');
  const beforeId = Number(req.query.beforeId || 0);
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.pageSize || 30);
  const days = Number(req.query.days || 0);
  const mimeType = String(req.query.mimeType || '').toLowerCase();
  if (purpose && !['question_audio', 'image'].includes(purpose)) {
    return sendError(res, 'Select an image or audio filter.', 400);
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
  res.setHeader('Cache-Control', 'no-store');
  await ensureMediaLibrarySchema();
  const result = await listLibraryMedia(req.user.id, {
    purpose,
    beforeId,
    page,
    pageSize,
    days,
    mimeType,
    sort: String(req.query.sort || ''),
    search: String(req.query.search || '').trim().slice(0, 150),
  });
  return sendSuccess(res, result, 'Loaded media library');
});

export const createMediaMetadata = asyncHandler(async (req, res) => {
  if (!req.body?.fileUrl) {
    return sendError(res, 'fileUrl is required.', 400);
  }
  if (/^sha256_/i.test(String(req.body.assetKey || ''))) {
    return sendError(res, 'This asset key is reserved for library uploads.', 400);
  }
  await ensureMediaTables();
  const saved = await registerMediaAsset(req.user.id, req.body);
  return sendSuccess(res, saved, 'Registered media asset metadata', 201);
});

export const uploadMediaBlob = asyncHandler(async (req, res) => {
  if (!req.body?.dataBase64) {
    return sendError(res, 'dataBase64 is required to upload audio or image media.', 400);
  }
  const saved = await saveMediaFileToSsdStorage(req.user.id, req.body);
  return sendSuccess(res, saved, saved.reused ? 'Reused existing library file' : 'Saved media to library', saved.reused ? 200 : 201);
});

const handleStreamAsset = (defaultMime, notFoundMessage) =>
  asyncHandler(async (req, res) => {
    const { assetKey } = req.params;
    if (!/^[a-z0-9_-]{6,96}$/i.test(String(assetKey || ''))) {
      return sendError(res, 'Invalid media asset key.', 400);
    }

    const found = await resolveStoredMediaFile(assetKey);
    if (!found) {
      return sendError(res, notFoundMessage, 404);
    }

    const mimeType = found.meta?.mimeType || defaultMime;
    if (mimeType === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
    }
    if (found.fullPath) {
      return streamFileWithRange(req, res, found.fullPath, mimeType);
    }
    if (found.legacyBuffer) {
      return sendBufferWithRange(req, res, found.legacyBuffer, mimeType);
    }
    return sendError(res, notFoundMessage, 404);
  });

/**
 * GET /api/media/file/:assetKey — streams question audio/images from Hostinger SSD with HTTP 206 support.
 */
export const streamMediaBlob = handleStreamAsset('application/octet-stream', 'Media asset not found.');

/**
 * GET /api/media/voice/:assetKey — streams student voice recordings from Hostinger SSD with HTTP 206 support.
 */
export const streamVoiceStorageFile = handleStreamAsset('audio/webm', 'Recorded voice file not found.');
