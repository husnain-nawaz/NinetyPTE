import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { Reader } from 'maxmind';

const decompress = promisify(gunzip);
const database = new URL('../../data/user-country.mmdb.gz', import.meta.url);
const unknownCountry = { countryCode: null, source: 'client-fallback' };
const edgeHeaders = ['cf-ipcountry', 'x-vercel-ip-country', 'cloudfront-viewer-country', 'x-country-code', 'x-geoip-country'];
const regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
let countryDatabase;

function normalizeCountry(value) {
  const code = String(value || '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== 'ZZ' && regionNames.of(code) ? code : null;
}

function normalizeIp(value) {
  const ip = (value || '').trim().replace(/^::ffff:/i, '');
  return isIP(ip) ? ip : null;
}

function lookupCountry(ip) {
  if (!ip) return null;
  countryDatabase ??= readFile(database).then(decompress).then((buffer) => new Reader(buffer)).catch((error) => {
    console.error('[Visitor country] Could not load the offline country database:', error.message);
    return null;
  });
  return countryDatabase.then((reader) => normalizeCountry(reader?.get(ip)?.country?.iso_code));
}

export async function resolveVisitorCountry(req, { requireNetwork = false } = {}) {
  const peer = normalizeIp(req.socket?.remoteAddress);
  const localSocket = req.socket && !req.socket.remoteAddress && !req.socket.remoteFamily;
  const localProxy = localSocket || peer === '::1' || peer?.startsWith('127.');
  const forwardedFor = req.get('x-forwarded-for');
  const realIp = req.get('x-real-ip');
  // Hostinger's local proxy sets X-Real-IP and appends its client to the end of X-Forwarded-For.
  const ip = localProxy ? normalizeIp(realIp) || normalizeIp(forwardedFor?.split(',').at(-1))
    : forwardedFor || realIp ? null : peer;
  const networkCountry = await lookupCountry(ip);
  if (requireNetwork) return networkCountry ? { countryCode: networkCountry, source: 'ip-database' } : unknownCountry;
  const edgeCountry = localProxy ? edgeHeaders.map((header) => normalizeCountry(req.get(header))).find(Boolean) : null;

  if (edgeCountry && networkCountry && edgeCountry !== networkCountry) return unknownCountry;
  if (edgeCountry) return { countryCode: edgeCountry, source: 'edge-header' };
  if (networkCountry) return { countryCode: networkCountry, source: 'ip-database' };
  return unknownCountry;
}
