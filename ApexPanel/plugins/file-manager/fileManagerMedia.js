import { fetchManagedMedia, fetchMediaRecycleBin, MIME_BY_EXTENSION } from '../../services/apexPanelApi';
import { MEDIA_ARCHIVE_NAME } from '../../../backend/shared/mediaDownload.js';
import { JOB_RESUME_FOLDER } from '../../../backend/shared/jobListings.js';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';
import { fetchResumeBlob } from '../../../frontend/src/jobs/jobApplicationApi';
import { notify } from '../../../frontend/src/notifications';
import { apiRequest } from '../../services/adminApiRequest';

const MEDIA_FILE_URL = /^\/api\/media\/file\/[a-z0-9_-]{6,96}$/i;
const MOCK_RECORDING_URL = /^\/api\/media\/library\/mock-recordings\/[1-9]\d*\/voice_[1-9]\d*_[a-f0-9]{20}$/;
const PRACTICE_RECORDING_URL = /^\/api\/media\/library\/practice-recordings\/voice_[1-9]\d*_[a-f0-9]{20}$/;
export const MEDIA_TYPES = {
  image: { label: 'Image', accept: 'image/*' },
  question_audio: { label: 'Audio', accept: 'audio/*,.webm,.m4a,.opus' },
  video: { label: 'Video', accept: 'video/mp4,video/webm,.mp4,.webm' },
  resource: { label: 'File' },
};
export const JOB_CV_STATUSES = {
  active: { label: 'Active', tone: 'text-emerald-700 dark:text-emerald-300' },
  inactive: { label: 'Inactive', tone: 'text-amber-700 dark:text-amber-300' },
  trashed: { label: 'In Recycle Bin', tone: 'text-slate-600 dark:text-zinc-300' },
  deleted: { label: 'Deleted', tone: 'text-rose-700 dark:text-rose-300' },
};
export const RECYCLED_JOB_CV = { label: 'In Recycle Bin', tone: 'text-amber-700 dark:text-amber-300' };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function displayName(asset) {
  return String(asset.originalName || '').replace(/[\\/]/g, '_').trim() || asset.assetKey;
}

function toFile(asset, id, name, timestamp = asset.trashedAt || asset.createdAt) {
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
  return Object.hasOwn(MEDIA_TYPES, asset.purpose) && (MEDIA_FILE_URL.test(asset.fileUrl) ||
    (asset.mockRecording && MOCK_RECORDING_URL.test(asset.fileUrl)) ||
    (asset.practiceRecording && PRACTICE_RECORDING_URL.test(asset.fileUrl)));
}

export async function fetchFileManagerPage({ recycled, ...options }) {
  if (options.folder === JOB_RESUME_FOLDER) {
    const params = new URLSearchParams({
      page: options.page, pageSize: options.pageSize, sort: options.sort, search: options.search,
    });
    const result = await apiRequest('/api/cms/jobs/resumes?' + params, { signal: options.signal });
    const filePath = uniqueFilePaths();
    return { ...result, items: result.items.map((resume) => {
      const purpose = resume.mimeType.startsWith('image/') ? 'image' : 'resource';
      const fileUrl = resume.recycleId
        ? `/api/cms/jobs/applicants/recycle-bin/${encodeURIComponent(resume.recycleId)}/resume?resumeId=${encodeURIComponent(resume.id)}`
        : `/api/cms/jobs/resumes/${encodeURIComponent(resume.id)}/file`;
      return {
        ...toFile({ ...resume, purpose, fileUrl }, filePath(resume.filename), resume.filename, resume.createdAt),
        resume,
        storage: { source: 'media-storage', registeredProvider: 'local', status: resume.status, relativePath: resume.relativePath },
      };
    }) };
  }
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

function uniqueFilePaths() {
  const paths = new Set();
  const nextSuffix = new Map();
  return (name) => {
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
    return id;
  };
}

function toUniqueFiles(assets) {
  const filePath = uniqueFilePaths();
  return assets.filter(managedFile).map((asset) => {
    const id = filePath(displayName(asset));
    return { ...toFile(asset, id, id.slice(1)), ...((asset.mockRecording || asset.practiceRecording) && {
      storage: asset.storage, accountNumber: asset.accountNumber,
    }) };
  });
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

export function resourcePreviewMime(file) {
  if (file.purpose !== 'resource' || file.resume) return null;
  const extensionStart = file.name.lastIndexOf('.');
  if (extensionStart < 0) return null;
  const extension = file.name.slice(extensionStart + 1).toLowerCase();
  if (extension === 'svg') return null;
  return extension === 'pdf' ? 'application/pdf' : MIME_BY_EXTENSION.get(extension) || null;
}

export function downloadMedia(file) {
  if (file.resume) {
    void fetchResumeBlob(file.url).then((blob) => {
      const url = URL.createObjectURL(blob);
      downloadMedia({ url, name: file.name });
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }).catch((error) => notify.error(error.message || 'Could not download this CV.'));
    return;
  }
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
