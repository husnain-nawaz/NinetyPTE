import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';
import { asyncHandler, sendError } from '../../shared/apiResponse.js';
import { MAX_BULK_DOWNLOAD_FILES, MEDIA_ARCHIVE_NAME, MIN_BULK_DOWNLOAD_FILES } from '../../shared/mediaDownload.js';
import { getDashboardMediaOwnerId } from '../auth/auth.model.js';
import { isGradingMediaKey, libraryAssetKey } from './managedMediaReference.js';
import { getLegacyMediaBlobByKey, listLegacyMediaBlobKeys, listLibraryDownloadAssets } from './media.model.js';
import { resolveManagedMediaLocation } from './voiceStorage.service.js';

function selectedAssetIds(value) {
  if (typeof value !== 'string' || value.length > MAX_BULK_DOWNLOAD_FILES * 11) return null;
  const input = value.split(',');
  if (input.length < MIN_BULK_DOWNLOAD_FILES || input.length > MAX_BULK_DOWNLOAD_FILES) return null;
  if (input.some((id) => !/^[1-9][0-9]{0,9}$/.test(id) || Number(id) > 0xffffffff)) return null;
  const ids = input.map(Number);
  return new Set(ids).size === ids.length ? ids : null;
}

function archiveEntryName({ originalName, assetKey }, usedNames) {
  let name = String(originalName || '').normalize('NFC').replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').trim().replace(/[. ]+$/, '') || assetKey;
  if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = `_${name}`;
  const extension = path.extname(name);
  const suffix = Buffer.byteLength(extension) <= 32 ? extension : '';
  const stem = name.slice(0, name.length - suffix.length);
  let base = '';
  for (const character of stem) {
    if (Buffer.byteLength(base + character + suffix) > 248) break;
    base += character;
  }
  let result = base + suffix;
  for (let index = 2; usedNames.has(result.toLowerCase()); index++) {
    result = `${base} (${index})${suffix}`;
  }
  usedNames.add(result.toLowerCase());
  return result;
}

export const downloadMediaLibraryArchive = asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const ids = selectedAssetIds(req.query.ids);
  if (!ids) return sendError(res, `Select ${MIN_BULK_DOWNLOAD_FILES} to ${MAX_BULK_DOWNLOAD_FILES} different files.`, 400);

  const ownerId = await getDashboardMediaOwnerId(req.user);
  const includeGradingMedia = req.user.role === 'superadmin';
  const assets = await listLibraryDownloadAssets(ownerId, ids, includeGradingMedia);
  if (assets.length !== ids.length || assets.some(({ fileUrl, assetKey }) => (
    !libraryAssetKey(fileUrl) || fileUrl !== `/api/media/file/${assetKey}` ||
    /^voice_/i.test(assetKey) || (!includeGradingMedia && isGradingMediaKey(assetKey))
  ))) return sendError(res, 'One or more selected files are unavailable.', 404);

  const locations = await Promise.all(assets.map(async (asset) => {
    const { localFile } = await resolveManagedMediaLocation(asset);
    return { ...asset, localFile };
  }));
  const legacyKeys = await listLegacyMediaBlobKeys(locations.filter(({ localFile }) => !localFile).map(({ assetKey }) => assetKey));
  if (locations.some(({ localFile, assetKey }) => !localFile && !legacyKeys.has(assetKey))) {
    return sendError(res, 'One or more selected files are missing from storage.', 404);
  }

  res.attachment(MEDIA_ARCHIVE_NAME);
  if (req.method === 'HEAD') return res.end();

  const byId = new Map(locations.map((asset) => [Number(asset.id), asset]));
  const names = new Set();
  const archive = new yazl.ZipFile();
  const controller = new AbortController();
  const { signal } = controller;
  const failArchive = (error) => archive.outputStream.destroy(error);
  archive.on('error', failArchive);

  for (const id of ids) {
    const asset = byId.get(id);
    const name = archiveEntryName(asset, names);
    archive.addReadStreamLazy(name, { compress: false, size: asset.localFile?.stat.size }, (callback) => {
      if (signal.aborted) return callback(signal.reason);
      const addStream = (stream) => callback(null, stream.once('error', failArchive));
      if (asset.localFile) return addStream(fs.createReadStream(asset.localFile.fullPath, { signal }));
      getLegacyMediaBlobByKey(asset.assetKey).then((blob) => {
        if (signal.aborted) return callback(signal.reason);
        if (!blob?.blobData?.length) return callback(new Error('A selected file is missing from storage.'));
        addStream(Readable.from([blob.blobData], { signal, objectMode: false }));
      }, callback);
    });
  }

  try {
    archive.end();
    await pipeline(archive.outputStream, res);
  } catch (error) {
    if (!res.destroyed) throw error;
    if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('[Media archive]', error.message);
  } finally {
    controller.abort();
  }
});
