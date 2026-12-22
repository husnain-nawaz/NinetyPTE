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

export function buildStorageTree(entries) {
  const folders = new Map(entries.map((entry) => [entry.id, {
    ...entry,
    label: entry.id === '/' ? 'Storage sources' : entry.parentId === '/' ? STORAGE_SOURCES[entry.label] || entry.label
      : entry.id === '/media-storage/general' ? 'General' : entry.label,
  }]));
  for (const folder of folders.values()) {
    folder.parent = folders.get(folder.parentId) || null;
    folder.children = folder.children.map((id) => folders.get(id)).sort((a, b) => a.label.localeCompare(b.label));
  }
  return folders;
}
