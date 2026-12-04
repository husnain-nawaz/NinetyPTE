import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  ensureMediaTables,
  getMediaBlobByKey,
  listUserMediaAssets,
  registerMediaAsset,
  saveUploadedMediaBlob,
} from './media.model.js';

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
  const total = buffer.length;
  const rangeHeader = req.headers.range;

  res.setHeader('Content-Type', blob.mimeType || 'application/octet-stream');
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
});
