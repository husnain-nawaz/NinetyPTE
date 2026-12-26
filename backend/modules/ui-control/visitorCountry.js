import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { readRequestNetwork } from '../../shared/requestNetwork.js';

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

function lookupCountry(ip) {
  if (!ip) return null;
  countryDatabase ??= Promise.all([import('maxmind'), readFile(database).then(decompress)])
    .then(([{ Reader }, buffer]) => new Reader(buffer))
    .catch((error) => {
      console.error('[Visitor country] Could not load the offline country database:', error.message);
      return null;
    });
  return countryDatabase.then((reader) => normalizeCountry(reader?.get(ip)?.country?.iso_code));
}

export async function resolveVisitorCountry(req, { requireNetwork = false } = {}) {
  const { clientIp, viaLocalProxy, hasForwardingHeaders } = readRequestNetwork(req);
  const ip = viaLocalProxy || !hasForwardingHeaders ? clientIp : null;
  const networkCountry = await lookupCountry(ip);
  if (requireNetwork) return networkCountry ? { countryCode: networkCountry, source: 'ip-database' } : unknownCountry;
  const edgeCountry = viaLocalProxy ? edgeHeaders.map((header) => normalizeCountry(req.get(header))).find(Boolean) : null;

  if (edgeCountry && networkCountry && edgeCountry !== networkCountry) return unknownCountry;
  if (edgeCountry) return { countryCode: edgeCountry, source: 'edge-header' };
  if (networkCountry) return { countryCode: networkCountry, source: 'ip-database' };
  return unknownCountry;
}
