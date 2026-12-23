import { getTimezone } from 'countries-and-timezones';
import { inferCountryFromTimeZone } from '../utils/countryRegions.js';

export const PROMOTION_GEO_CACHE_KEY = 'ninetypte_promo_geo_v1';
const knownCountryTtl = 6 * 60 * 60 * 1000;
const unknownCountryTtl = 30 * 60 * 1000;
let cachedGeo;

export function corroborateCountry(networkCountry, timeZoneCountries, localeCountry) {
  if (!networkCountry || !timeZoneCountries.includes(networkCountry)) return null;
  return timeZoneCountries.length === 1 || networkCountry === localeCountry ? networkCountry : null;
}

function readCachedGeo(timeZone, now) {
  try {
    const stored = JSON.parse(localStorage.getItem(PROMOTION_GEO_CACHE_KEY) || 'null');
    if (stored?.checkedAt > (cachedGeo?.checkedAt || 0)) cachedGeo = stored;
  } catch {
    // Use the in-memory result when storage is unavailable.
  }
  return cachedGeo?.timeZone === timeZone && cachedGeo.expiresAt > now ? cachedGeo : null;
}

function browserRegion() {
  try {
    return new Intl.Locale(navigator.language).region ?? null;
  } catch {
    return null;
  }
}

export function readPromotionLocation() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const timeZoneCountries = getTimezone(timeZone)?.countries || [];
  const geo = readCachedGeo(timeZone, Date.now());
  return {
    timeZone,
    needsLookup: !geo,
    visitorCountry: corroborateCountry(geo?.countryCode, timeZoneCountries, browserRegion()),
    regionalThemeCountry: (geo?.source === 'edge-header' && geo.countryCode) || inferCountryFromTimeZone(),
  };
}

export function rememberPromotionGeo(geo, timeZone) {
  const countryCode = /^[A-Z]{2}$/.test(geo.countryCode || '') ? geo.countryCode : null;
  const checkedAt = Date.now();
  cachedGeo = {
    countryCode,
    source: geo.source,
    timeZone,
    checkedAt,
    expiresAt: checkedAt + (countryCode ? knownCountryTtl : unknownCountryTtl),
  };
  try {
    localStorage.setItem(PROMOTION_GEO_CACHE_KEY, JSON.stringify(cachedGeo));
  } catch {
    // The current page can still reuse the in-memory result.
  }
}
