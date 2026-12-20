import { fetchManagedMedia } from '../../services/superAdminApi';

const MEDIA_FILE_URL = /^\/api\/media\/file\/[a-z0-9_-]{6,96}$/i;
export const MEDIA_TYPES = {
  image: { label: 'Image', accept: 'image/*' },
  question_audio: { label: 'Audio', accept: 'audio/*,.webm,.m4a,.opus' },
  video: { label: 'Video', accept: 'video/mp4,video/webm,.mp4,.webm' },
};
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function displayName(asset) {
  return String(asset.originalName || '').replace(/[\\/]/g, '_').trim() || asset.assetKey;
}

function toFile(asset, id, name, advanced) {
  const date = asset.createdAt ? new Date(asset.createdAt) : null;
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
    ...(advanced && { storage: asset.storage || { source: 'unverified', status: 'unverified' } }),
    questionAttachments: Array.isArray(asset.questionAttachments) ? asset.questionAttachments : null,
  };
}

function managedFile(asset) {
  return Object.hasOwn(MEDIA_TYPES, asset.purpose) && MEDIA_FILE_URL.test(asset.fileUrl);
}

export async function fetchFileManagerPage(options) {
  const page = await fetchManagedMedia({ view: 'picker', ...options });
  const items = page.items.filter(managedFile).map((asset) => {
    const name = displayName(asset);
    return toFile(asset, `/${asset.id}-${name}`, name);
  });
  return { ...page, items };
}

export async function fetchFileManagerUsageCounts({ signal, purpose, search }) {
  const result = await fetchManagedMedia({ view: 'picker', purpose, search, countsOnly: true, signal });
  return result.usageCounts;
}

export async function fetchFileQuestionUsage({ purpose, assetId, signal }) {
  const result = await fetchManagedMedia({ view: 'picker', purpose, assetId, includeQuestionUsage: true, signal });
  return result.items[0]?.questionAttachments ?? null;
}

export async function fetchFileManagerMedia({ signal, purpose, advanced } = {}) {
  const assets = [];
  let beforeId;
  do {
    const page = await fetchManagedMedia({
      pageSize: 48, beforeId, includeQuestionUsage: true, includeStorage: advanced, purpose, signal,
    });
    assets.push(...page.items);
    beforeId = page.nextCursor;
  } while (beforeId);

  const paths = new Set();
  const nextSuffix = new Map();
  const files = [];
  // Assign duplicate names oldest first so a new upload keeps existing file IDs stable.
  for (const asset of assets.reverse()) {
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
    files.push(toFile(asset, id, id.slice(1), advanced));
  }
  return files.reverse();
}

export function questionUsageStatus(file) {
  if (!Array.isArray(file.questionAttachments)) return 'unknown';
  return file.questionAttachments.length ? 'attached' : 'unattached';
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
