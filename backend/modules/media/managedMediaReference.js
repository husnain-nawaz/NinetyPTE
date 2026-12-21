export const GRADING_MEDIA_KEY_PREFIX = 'grading_';
export const REGULAR_MEDIA_KEY_PREFIX = 'sha256_';

export function isGradingMediaKey(assetKey) {
  return typeof assetKey === 'string' && assetKey.toLowerCase().startsWith(GRADING_MEDIA_KEY_PREFIX);
}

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
