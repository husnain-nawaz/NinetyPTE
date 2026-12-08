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

export function buildStorageTree(files) {
  const root = { id: '/', label: 'Storage sources', parent: null, children: [], files: [], count: 0 };
  const folders = new Map([[root.id, root]]);

  for (const file of files || []) {
    const storage = file.storage;
    const source = Object.hasOwn(STORAGE_SOURCES, storage?.source ?? '') ? storage.source : 'unverified';
    const parts = storage?.relativePath?.split('/').slice(0, -1) || [];
    const segments = [{ id: source, label: STORAGE_SOURCES[source] }, ...parts.map((name) => ({ id: name, label: name }))];
    let parent = root;
    root.count += 1;
    for (const segment of segments) {
      const id = `${parent.id === '/' ? '' : parent.id}/${segment.id}`;
      if (!folders.has(id)) {
        const folder = { id, label: segment.label, parent, children: [], files: [], count: 0 };
        folders.set(id, folder);
        parent.children.push(folder);
      }
      parent = folders.get(id);
      parent.count += 1;
    }
    parent.files.push(file);
  }

  for (const folder of folders.values()) folder.children.sort((a, b) => a.label.localeCompare(b.label));
  return folders;
}
