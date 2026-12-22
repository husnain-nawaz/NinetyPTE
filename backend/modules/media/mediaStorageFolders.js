import { listLibraryStorageAssets } from './media.model.js';
import { inspectManagedMediaStorage } from './voiceStorage.service.js';
import { GENERAL_MEDIA_FOLDER } from './mediaUploadTargets.js';

const indices = new Map();
const refreshInterval = 60_000;

function storageFolder(folders, parent, label) {
  const id = `${parent.id === '/' ? '' : parent.id}/${label}`;
  if (!folders.has(id)) {
    folders.set(id, { id, label, parentId: parent.id, children: new Set(), count: 0, counts: {}, assetIds: [] });
    parent.children.add(id);
  }
  return folders.get(id);
}

async function buildStorageIndex(ownerId, includeGradingMedia) {
  const assets = await listLibraryStorageAssets(ownerId, includeGradingMedia);
  const root = { id: '/', parentId: null, children: new Set(), count: 0, counts: {}, assetIds: [] };
  const folders = new Map([[root.id, root]]);
  storageFolder(folders, storageFolder(folders, root, 'media-storage'), GENERAL_MEDIA_FOLDER);

  // Restrict concurrent filesystem checks in large libraries.
  for (let offset = 0; offset < assets.length; offset += 128) {
    const files = await inspectManagedMediaStorage(assets.slice(offset, offset + 128));
    for (const file of files) {
      const { source, relativePath } = file.storage;
      const parts = [source, ...(relativePath?.split('/').slice(0, -1) || [])];
      const isGeneral = parts[1] === GENERAL_MEDIA_FOLDER;
      let parent = root;
      root.count += 1;
      root.counts[file.purpose] = (root.counts[file.purpose] || 0) + 1;
      if (isGeneral) root.counts.general = (root.counts.general || 0) + 1;
      for (const part of parts) {
        parent = storageFolder(folders, parent, part);
        parent.count += 1;
      }
      parent.counts[file.purpose] = (parent.counts[file.purpose] || 0) + 1;
      if (isGeneral) parent.counts.general = (parent.counts.general || 0) + 1;
      parent.assetIds.push(Number(file.id));
    }
  }
  return { folders, checkedAt: new Date() };
}

export function getMediaStorageIndex(ownerId, includeGradingMedia, refresh = false) {
  const key = `${ownerId}:${includeGradingMedia}`;
  const existing = indices.get(key);
  const now = Date.now();
  if (existing && (existing.expires === Infinity || (!refresh && existing.expires > now))) return existing.result;
  for (const [entryKey, entry] of indices) {
    if (entry.expires <= now) indices.delete(entryKey);
  }

  const entry = { expires: Infinity };
  entry.result = buildStorageIndex(ownerId, includeGradingMedia).then((result) => {
    entry.expires = Date.now() + refreshInterval;
    return result;
  }).catch((error) => {
    if (indices.get(key) === entry) indices.delete(key);
    throw error;
  });
  indices.set(key, entry);
  return entry.result;
}

export function invalidateMediaStorageIndex(ownerId) {
  indices.delete(`${ownerId}:true`);
  indices.delete(`${ownerId}:false`);
}

export function describeMediaStorageFolders({ folders, checkedAt }) {
  return {
    checkedAt,
    folders: [...folders.values()].map(({ id, label, parentId, children, count, counts }) => ({
      id, label, parentId, children: [...children], count, counts,
    })),
  };
}
