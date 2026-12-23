import { inferCountryFromTimeZone } from '../utils/countryRegions.js';

export const PROMOTION_GEO_CACHE_KEY = 'ninetypte_promo_geo_v1';
const themeCountryTtl = 6 * 60 * 60 * 1000;
let cachedGeo;

function readCachedGeo() {
  try {
    const stored = JSON.parse(localStorage.getItem(PROMOTION_GEO_CACHE_KEY) || 'null');
    if (stored?.checkedAt > (cachedGeo?.checkedAt || 0)) cachedGeo = stored;
  } catch {
    // Use the in-memory result when storage is unavailable.
  }
  return cachedGeo;
}

export function readPromotionLocation() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const geo = readCachedGeo();
  const recentThemeCountry = geo?.source === 'edge-header' && geo.timeZone === timeZone &&
    Date.now() - geo.checkedAt < themeCountryTtl ? geo.countryCode : null;
  return {
    timeZone,
    visitorCountry: geo?.countryCode || null,
    regionalThemeCountry: recentThemeCountry || inferCountryFromTimeZone(),
  };
}

export function rememberPromotionGeo(geo, timeZone, checkedAt) {
  if (readCachedGeo()?.checkedAt > checkedAt) return;
  const countryCode = /^[A-Z]{2}$/.test(geo.countryCode || '') ? geo.countryCode : null;
  cachedGeo = {
    countryCode,
    source: geo.source,
    timeZone,
    checkedAt,
  };
  try {
    localStorage.setItem(PROMOTION_GEO_CACHE_KEY, JSON.stringify(cachedGeo));
  } catch {
    // The current page can still reuse the in-memory result.
  }
}
