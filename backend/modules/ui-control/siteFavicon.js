import { asyncHandler } from '../../shared/apiResponse.js';
import { DEFAULT_SITE_FAVICON_PATH, SITE_FAVICON_CONTROL, SITE_FAVICON_SIZE } from '../../shared/siteFavicon.js';
import { findUiControlByKey } from './uiControl.model.js';

const pngDataPrefix = 'data:image/png;base64,';
const maxPngBytes = 64 * 1024;
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const pngEnd = Buffer.from('0000000049454e44ae426082', 'hex');

export function readFaviconPng(value) {
  if (typeof value !== 'string' || !value.startsWith(pngDataPrefix) ||
      value.length > pngDataPrefix.length + Math.ceil(maxPngBytes / 3) * 4) return null;

  const base64 = value.slice(pngDataPrefix.length);
  const png = Buffer.from(base64, 'base64');
  if (png.length < 57 || png.length > maxPngBytes || png.toString('base64') !== base64 ||
      !png.subarray(0, 8).equals(pngSignature) || png.readUInt32BE(8) !== 13 ||
      png.toString('latin1', 12, 16) !== 'IHDR' || png.readUInt32BE(16) !== SITE_FAVICON_SIZE ||
      png.readUInt32BE(20) !== SITE_FAVICON_SIZE || !png.subarray(-12).equals(pngEnd)) return null;
  return png;
}

export const serveSiteFavicon = asyncHandler(async (_req, res) => {
  const control = await findUiControlByKey(SITE_FAVICON_CONTROL).catch(() => null);
  const image = control?.isEnabled ? readFaviconPng(control.config?.image) : null;
  res.set('Cache-Control', 'no-cache');
  if (!image) return res.redirect(DEFAULT_SITE_FAVICON_PATH);
  return res.type('image/png').send(image);
});
