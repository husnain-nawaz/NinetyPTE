import { listLibraryStorageAssets } from './media.model.js';
import { inspectManagedMediaStorage } from './voiceStorage.service.js';
import { GENERAL_MEDIA_FOLDER, MEDIA_PURPOSE_LABELS, QUESTION_MEDIA_ROOT } from './mediaUploadTargets.js';
import { listQuestionFileUsage } from './questionMediaUsage.js';

const indices = new Map();
const refreshInterval = 60_000;
const mediaStorage = 'media-storage';

function storageFolder(folders, parent, label) {
  const id = `${parent.id === '/' ? '' : parent.id}/${label}`;
  if (!folders.has(id)) {
    folders.set(id, { id, label, parentId: parent.id, children: new Set(), counts: {}, assetIds: new Set() });
    parent.children.add(id);
  }
  return folders.get(id);
}

function addFile(folder, file, isGeneral = false) {
  const id = Number(file.id);
  if (folder.assetIds.has(id)) return;
  folder.assetIds.add(id);
  folder.counts[file.purpose] = (folder.counts[file.purpose] || 0) + 1;
  if (isGeneral) folder.counts.general = (folder.counts.general || 0) + 1;
}

function addPath(folders, ancestor, parts, file, isGeneral = false) {
  let parent = ancestor;
  for (const part of parts) {
    parent = storageFolder(folders, parent, part);
    addFile(parent, file, isGeneral);
  }
}

async function buildStorageIndex({ assets, usage }) {
  const root = { id: '/', parentId: null, children: new Set(), counts: {}, assetIds: new Set() };
  const folders = new Map([[root.id, root]]);
  const local = storageFolder(folders, root, mediaStorage);
  storageFolder(folders, local, GENERAL_MEDIA_FOLDER);

  // Restrict concurrent filesystem checks in large libraries.
  for (let offset = 0; offset < assets.length; offset += 128) {
    const files = await inspectManagedMediaStorage(assets.slice(offset, offset + 128));
    for (const file of files) {
      const { source, relativePath } = file.storage;
      const parts = [source, ...(relativePath?.split('/').slice(0, -1) || [])];
      const isGeneral = parts[1] === GENERAL_MEDIA_FOLDER;
      addFile(root, file, isGeneral);
      addPath(folders, root, parts, file, isGeneral);
    }
  }

  // Question folders also include files used by that module, wherever the file is stored.
  const questionFiles = storageFolder(folders, local, QUESTION_MEDIA_ROOT);
  for (const file of assets) {
    for (const [module, membership] of usage.get(Number(file.id)) ?? []) {
      const path = module.split('/');
      const branches = membership.tracks.length === 2 ? [...membership.tracks, 'linked'] : membership.tracks;
      addFile(questionFiles, file);
      for (const branch of branches) addPath(folders, questionFiles, [...path, branch, MEDIA_PURPOSE_LABELS[file.purpose]], file);
    }
  }
  return { folders, usage, checkedAt: new Date() };
}

function getMediaIndex(ownerId, includeGradingMedia, refresh = false) {
  const key = `${ownerId}:${includeGradingMedia}`;
  const existing = indices.get(key);
  const now = Date.now();
  if (existing && (existing.buildingFolders || existing.expires === Infinity || (!refresh && existing.expires > now))) return existing;
  for (const [entryKey, entry] of indices) {
    if (!entry.buildingFolders && entry.expires <= now) indices.delete(entryKey);
  }

  const entry = { expires: Infinity };
  entry.result = listLibraryStorageAssets(ownerId, includeGradingMedia).then(async (assets) => {
    const usage = await listQuestionFileUsage(assets);
    entry.expires = Date.now() + refreshInterval;
    return { assets, usage };
  }).catch((error) => {
    if (indices.get(key) === entry) indices.delete(key);
    throw error;
  });
  indices.set(key, entry);
  return entry;
}

export function getMediaStorageIndex(ownerId, includeGradingMedia, refresh) {
  const entry = getMediaIndex(ownerId, includeGradingMedia, refresh);
  if (!entry.folders) {
    entry.buildingFolders = true;
    entry.folders = entry.result.then(buildStorageIndex).catch((error) => {
      entry.folders = undefined;
      throw error;
    }).finally(() => { entry.buildingFolders = false; });
  }
  return entry.folders;
}

export async function getMediaFileUsage(ownerId, includeGradingMedia) {
  return (await getMediaIndex(ownerId, includeGradingMedia).result).usage;
}

export function invalidateMediaStorageIndex(ownerId) {
  indices.delete(`${ownerId}:true`);
  indices.delete(`${ownerId}:false`);
}

export function invalidateQuestionMediaFolders() {
  indices.clear();
}

export function describeMediaStorageFolders({ folders, checkedAt }) {
  return {
    checkedAt,
    folders: [...folders.values()].map(({ id, label, parentId, children, assetIds, counts }) => ({
      id, label, parentId, children: [...children], count: assetIds.size, counts,
    })),
  };
}

export function describeRecordingStorageFolders(directory, files, defaultBranches = []) {
  const local = { id: '/media-storage', children: new Set() };
  const folders = new Map();
  const branch = storageFolder(folders, local, directory);
  branch.counts.question_audio = 0;
  for (const label of defaultBranches) storageFolder(folders, branch, label).counts.question_audio = 0;
  for (const file of files) {
    addPath(folders, local, file.folder.slice(local.id.length + 1).split('/'), file);
  }
  return describeMediaStorageFolders({ folders }).folders;
}

export function pageRecordingFiles(files, { folder, page, pageSize, search, sort, days, mimeType }) {
  const query = search.toLowerCase();
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const matches = files.filter((file) =>
    (file.folder === folder || (query && file.folder.startsWith(folder + '/'))) &&
    (!query || `${file.folder}/${file.originalName}`.toLowerCase().includes(query)) &&
    (!mimeType || file.mimeType === mimeType) && (!days || new Date(file.createdAt).getTime() >= since));
  const compare = {
    name: (a, b) => a.originalName.localeCompare(b.originalName),
    reverseName: (a, b) => b.originalName.localeCompare(a.originalName),
    largest: (a, b) => b.byteSize - a.byteSize, smallest: (a, b) => a.byteSize - b.byteSize,
    oldest: (a, b) => a.id - b.id, newest: (a, b) => b.id - a.id,
  };
  matches.sort(Object.hasOwn(compare, sort) ? compare[sort] : compare.newest);
  const total = matches.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  return { items: matches.slice(start, start + pageSize), total, totalPages, page: currentPage, pageSize, formats: [] };
}
