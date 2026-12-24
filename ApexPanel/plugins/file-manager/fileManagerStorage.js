import { PRACTICE_SKILL_GROUPS } from '../../../backend/shared/practiceTasksMeta.js';
import { QUESTION_MEDIA_ROOT } from '../../../backend/modules/media/mediaUploadTargets.js';

export const STORAGE_SOURCES = {
  'media-storage': 'Media filesystem',
  'legacy-filesystem': 'Legacy filesystem',
  'mysql-legacy': 'MySQL media blobs',
  unverified: 'Unverified locations',
};

export const STORAGE_PROVIDERS = {
  local: 'Filesystem',
  r2: 'Cloudflare R2',
  s3: 'Amazon S3',
  external: 'External URL',
};

const questionFolderLabels = new Map(PRACTICE_SKILL_GROUPS.flatMap(({ skill, label, tasks }) => [
  [skill, label], ...tasks.map(({ slug, title }) => [`${skill}/${slug}`, title]),
]));
const trackFolderLabels = { academic: 'PTE Academic', core: 'PTE Core', linked: 'Linked & shared' };

function folderLabel({ id, label, parentId }) {
  if (id === '/') return 'Storage sources';
  if (parentId === '/') return STORAGE_SOURCES[label] || label;
  if (id === '/media-storage/general') return 'General';
  const root = `/media-storage/${QUESTION_MEDIA_ROOT}`;
  if (id === root) return 'Question media';
  if (!id.startsWith(`${root}/`)) return label;
  const parts = id.slice(root.length + 1).split('/');
  if (parts.length === 3) return trackFolderLabels[parts[2]] || label;
  return questionFolderLabels.get(parts.join('/')) || label;
}

export function buildStorageTree(entries) {
  const folders = new Map(entries.map((entry) => [entry.id, {
    ...entry,
    label: folderLabel(entry),
  }]));
  for (const folder of folders.values()) {
    folder.parent = folders.get(folder.parentId) || null;
    folder.children = folder.children.map((id) => folders.get(id)).sort((a, b) => a.label.localeCompare(b.label));
  }
  return folders;
}
