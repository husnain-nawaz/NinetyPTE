export function libraryAssetKey(url) {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    const { pathname, protocol } = new URL(url, 'http://localhost');
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    return /^\/api\/media\/file\/([a-z0-9_-]{6,96})$/i.exec(pathname)?.[1].toLowerCase() ?? null;
  } catch {
    return null;
  }
}
