import { fetchManagedMedia, fetchMediaRecycleBin } from '../../services/superAdminApi';
import { MEDIA_ARCHIVE_NAME } from '../../../backend/shared/mediaDownload.js';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

const MEDIA_FILE_URL = /^\/api\/media\/file\/[a-z0-9_-]{6,96}$/i;
export const MEDIA_TYPES = {
  image: { label: 'Image', accept: 'image/*' },
  question_audio: { label: 'Audio', accept: 'audio/*,.webm,.m4a,.opus' },
  video: { label: 'Video', accept: 'video/mp4,video/webm,.mp4,.webm' },
  resource: { label: 'File' },
};
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function displayName(asset) {
  return String(asset.originalName || '').replace(/[\\/]/g, '_').trim() || asset.assetKey;
}

function toFile(asset, id, name) {
  const timestamp = asset.trashedAt || asset.createdAt;
  const date = timestamp ? new Date(timestamp) : null;
  return {
    id,
    assetId: asset.id,
    name,
    type: 'file',
    date: date && Number.isFinite(date.getTime()) ? date : new Date(0),
    size: Number(asset.byteSize) || 0,
    url: asset.fileUrl,
    purpose: asset.purpose,
    mimeType: asset.mimeType,
    questionAttachments: Array.isArray(asset.questionAttachments) ? asset.questionAttachments : null,
    trackUsage: asset.trackUsage,
    purging: Boolean(Number(asset.purging)),
  };
}

function managedFile(asset) {
  return Object.hasOwn(MEDIA_TYPES, asset.purpose) && MEDIA_FILE_URL.test(asset.fileUrl);
}

export async function fetchFileManagerPage({ recycled, ...options }) {
  const page = recycled ? await fetchMediaRecycleBin(options) : await fetchManagedMedia({ view: 'browser', ...options });
  return { ...page, items: toUniqueFiles(page.items) };
}

export async function fetchFileManagerUsageCounts({ signal, purpose, folder, scope, search }) {
  const result = await fetchManagedMedia({ view: 'browser', purpose, folder, scope, search, countsOnly: true, signal });
  return result.usageCounts;
}

export async function fetchFileManagerSummary(signal) {
  const result = await fetchManagedMedia({ view: 'browser', summaryOnly: true, signal });
  return result.summary;
}

export function fetchFileManagerStorageFolders({ signal, refreshStorage }) {
  return fetchManagedMedia({ view: 'browser', storageFolders: true, refreshStorage, signal });
}

export async function fetchFileManagerDetails({ purpose, assetId, signal, includeQuestionUsage, includeStorage }) {
  const result = await fetchManagedMedia({ view: 'browser', purpose, assetId, includeQuestionUsage, includeStorage, signal });
  const asset = result.items[0];
  return {
    questionAttachments: asset?.questionAttachments ?? null,
    ...(includeStorage && { storage: asset?.storage ?? { source: 'unverified', status: 'unverified' } }),
  };
}

function toUniqueFiles(assets) {
  const paths = new Set();
  const nextSuffix = new Map();
  const files = [];
  for (const asset of assets) {
    if (!managedFile(asset)) continue;

    const name = displayName(asset);
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : '';
    let id = `/${name}`;
    let suffix = nextSuffix.get(name) || 2;
    while (paths.has(id)) {
      id = `/${base} (${suffix})${extension}`;
      suffix += 1;
    }
    paths.add(id);
    nextSuffix.set(name, suffix);
    files.push(toFile(asset, id, id.slice(1)));
  }
  return files;
}

export function questionUsageStatus(file) {
  if (!Array.isArray(file.questionAttachments)) return 'unknown';
  return file.questionAttachments.length ? 'attached' : 'unattached';
}

export function fileTrackLabel(usage) {
  if (!usage?.tracks?.length) return '';
  if (usage.relationship === 'linked') return 'Linked';
  if (usage.relationship === 'shared') return 'Shared';
  if (usage.tracks.length === 2) return 'Academic + Core';
  return usage.tracks[0] === 'academic' ? 'Academic' : 'Core';
}

export function formatMediaSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${sizeFormat.format(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${sizeFormat.format(bytes / 1024 ** 2)} MB`;
  return `${sizeFormat.format(bytes / 1024 ** 3)} GB`;
}

export function formatMediaDate(date) {
  return date?.getTime() ? dateFormat.format(date) : 'Date unavailable';
}

export function downloadMedia(file) {
  const link = document.createElement('a');
  link.href = file.url;
  link.download = file.name;
  link.click();
}

export async function downloadMediaArchive(ids, signal) {
  const query = new URLSearchParams({ ids: [...ids].join(',') });
  const url = `/api/media/library/download?${query}`;
  // Check with the same cookie session the browser will use for the ZIP download.
  const response = await fetchWithServiceRetry(url, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store', signal });
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('application/zip')) {
    const errors = {
      401: 'Sign in again to download files.',
      403: 'Bulk downloads require File Manager access.',
      404: 'One or more selected files are unavailable. Refresh the list and try again.',
    };
    throw new Error(errors[response.status] || 'Could not prepare the ZIP. Try again.');
  }
  if (!signal.aborted) downloadMedia({ url, name: MEDIA_ARCHIVE_NAME });
}
