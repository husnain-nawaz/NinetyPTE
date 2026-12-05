import fs from 'node:fs';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  ensureMediaTables,
  getMediaBlobByKey,
  listUserMediaAssets,
  registerMediaAsset,
  saveUploadedMediaBlob,
} from './media.model.js';
import { resolveStoredVoiceFile } from './voiceStorage.service.js';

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
  await ensureMediaTables();
  const saved = await saveUploadedMediaBlob(req.user.id, req.body);
  return sendSuccess(res, saved, 'Uploaded media asset cleanly', 201);
});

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

export const streamMediaBlob = asyncHandler(async (req, res) => {
  await ensureMediaTables();
  const { assetKey } = req.params;
  if (!/^[a-z0-9_-]{6,96}$/i.test(String(assetKey || ''))) {
    return sendError(res, 'Invalid media asset key.', 400);
  }

  const blob = await getMediaBlobByKey(assetKey);
  if (!blob || !blob.blobData) {
    return sendError(res, 'Media asset not found.', 404);
  }

  const buffer = Buffer.isBuffer(blob.blobData) ? blob.blobData : Buffer.from(blob.blobData);
  return sendBufferWithRange(req, res, buffer, blob.mimeType);
});

/**
 * GET /api/media/voice/:assetKey — streams stored voice recording from Hostinger disk folder
 * (or DB media_blobs backup if disk was wiped) with HTTP 206 byte-range support.
 */
export const streamVoiceStorageFile = asyncHandler(async (req, res) => {
  const { assetKey } = req.params;
  if (!/^[a-z0-9_-]{6,96}$/i.test(String(assetKey || ''))) {
    return sendError(res, 'Invalid voice asset key.', 400);
  }

  const found = await resolveStoredVoiceFile(assetKey);
  if (!found) {
    return sendError(res, 'Recorded voice file not found.', 404);
  }

  const { meta, fullPath, blobBuffer } = found;
  if (blobBuffer) {
    return sendBufferWithRange(req, res, blobBuffer, meta.mimeType || 'audio/webm');
  }

  const stat = await fs.promises.stat(fullPath);
  const total = stat.size;
  const rangeHeader = req.headers.range;

  res.setHeader('Content-Type', meta.mimeType || 'audio/webm');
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
});
