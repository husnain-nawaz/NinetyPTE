import fs from 'node:fs';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  ensureMediaTables,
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

export const createMediaMetadata = asyncHandler(async (req, res) => {
  if (!req.body?.fileUrl) {
    return sendError(res, 'fileUrl is required.', 400);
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
  return sendSuccess(res, saved, 'Saved media asset to SSD storage cleanly', 201);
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
