import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { libraryAssetKey } from '../../media/managedMediaReference.js';
import { getLegacyMediaBlobByKey } from '../../media/media.model.js';
import { resolveManagedMediaLocation } from '../../media/voiceStorage.service.js';

const MEDIA_FIELDS = ['audio_url', 'image_url', 'video_url'];
const LIBRARY_PURPOSES = new Set(['question_audio', 'image', 'video']);
const MIME_EXTENSIONS = {
  'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/mp4': '.m4a', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
  'audio/ogg': '.ogg', 'audio/webm': '.webm', 'audio/aac': '.aac', 'audio/flac': '.flac',
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
  'image/svg+xml': '.svg', 'image/avif': '.avif', 'video/mp4': '.mp4', 'video/webm': '.webm',
};

function mediaAssetKey(value, hostname) {
  if (typeof value !== 'string' || !/\/api\/media\/file\//i.test(value)) return null;
  try {
    const url = new URL(value, `https://${hostname}`);
    if (url.username || url.password || !['http:', 'https:'].includes(url.protocol) ||
        ![hostname, 'ninetypte.com', 'www.ninetypte.com'].includes(url.hostname)) return null;
    return libraryAssetKey(url.pathname.replace(/\/$/, ''));
  } catch {
    return null;
  }
}

function nestedMediaReferences(field, value, hostname) {
  const references = [];
  const nodes = [[field, value]];
  while (nodes.length) {
    const [pointer, node] = nodes.pop();
    if (typeof node === 'string') {
      const assetKey = mediaAssetKey(node, hostname);
      if (assetKey) references.push({ field: pointer, url: node, assetKey });
    } else if (node && typeof node === 'object') {
      for (const [name, child] of Object.entries(node)) {
        nodes.push([`${pointer}/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`, child]);
      }
    }
  }
  return references;
}

export function questionMediaReferences(record, promptDocument, modelAnswer, hostname) {
  const references = MEDIA_FIELDS.filter((field) => record[field]?.trim()).map((field) => ({
    field, url: record[field], assetKey: mediaAssetKey(record[field].trim(), hostname),
  }));
  const assetId = Number(record.media_asset_id);
  if (Number.isSafeInteger(assetId) && assetId > 0) references.push({ field: 'media_asset_id', assetId });
  return [
    ...references,
    ...nestedMediaReferences('/promptDocument', promptDocument, hostname),
    ...nestedMediaReferences('/modelAnswer', modelAnswer, hostname),
  ];
}

function mediaExtension(mimeType, originalName) {
  const suffix = extname(originalName || '').toLowerCase();
  return MIME_EXTENSIONS[mimeType?.split(';')[0].toLowerCase()] || (/^\.[a-z0-9]{1,10}$/.test(suffix) ? suffix : '.bin');
}

function referenceOnly(url) {
  if (url.trim().startsWith('data:')) return 'inline';
  return 'linked';
}

export async function exportQuestionMedia(references, assets, folder, addEntry, signal) {
  const files = [];
  const archived = new Map();
  for (const [index, reference] of references.entries()) {
    signal.throwIfAborted();
    const registered = reference.assetKey ? assets.byKey.get(reference.assetKey) : assets.byId.get(reference.assetId);
    const assetKey = registered?.asset_key || reference.assetKey;
    if (!assetKey) {
      files.push({ ...reference, status: reference.url ? referenceOnly(reference.url) : 'missing' });
      continue;
    }
    if (/^voice_/i.test(assetKey) || (registered && (!LIBRARY_PURPOSES.has(registered.purpose) ||
        registered.file_url !== `/api/media/file/${assetKey}`))) {
      files.push({ ...reference, status: 'unavailable' });
      continue;
    }
    const key = assetKey.toLowerCase();
    if (!archived.has(key)) {
      const path = `${folder}/media/${index + 1}`;
      archived.set(key, await writeQuestionMedia(assetKey, registered, path, addEntry, signal));
    }
    files.push({ ...reference, assetKey, ...archived.get(key) });
  }
  return files;
}

async function writeQuestionMedia(assetKey, registered, path, addEntry, signal) {
  if (registered) {
    const { localFile } = await resolveManagedMediaLocation({
      storageProvider: registered.storage_provider, storagePath: registered.storage_path, assetKey,
    });
    const handle = localFile && await open(localFile.fullPath, 'r').catch(() => null);
    if (handle) {
      try {
        signal.throwIfAborted();
        const stat = await handle.stat();
        if (stat.isFile()) {
          const entry = path + mediaExtension(registered.mime_type, registered.original_name);
          await addEntry(entry, handle.createReadStream({ signal }), { size: stat.size, compress: false });
          return { status: 'included', path: entry, storedMedia: registered };
        }
      } finally {
        await handle.close();
      }
    }
  }

  const legacy = await getLegacyMediaBlobByKey(assetKey);
  if (legacy?.blobData == null) return { status: 'missing', storedMedia: registered ?? null };
  const { blobData, ...legacyMedia } = legacy;
  const data = Buffer.isBuffer(blobData) ? blobData : Buffer.from(blobData);
  const entry = path + mediaExtension(legacyMedia.mimeType || registered?.mime_type, registered?.original_name);
  await addEntry(entry, Readable.from([data], { objectMode: false, signal }), { size: data.length, compress: false });
  return { status: 'included', path: entry, storedMedia: registered ?? null, legacyMedia };
}
