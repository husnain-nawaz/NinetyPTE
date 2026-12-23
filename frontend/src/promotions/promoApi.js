import { getAuthToken } from '../utils/auth';
import { createDefaultSitePromotionsConfig, normalizePromotionsConfig } from './promoPresets';

const PROMOTIONS_ENDPOINT = '/api/ui-control/site_promotions';

export async function fetchSitePromotions({ signal } = {}) {
  const res = await fetch(PROMOTIONS_ENDPOINT, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (res.status === 404) {
    return createDefaultSitePromotionsConfig();
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.message || `Failed to load promotions (${res.status})`);
  }

  return normalizePromotionsConfig(payload?.data?.config || {});
}

export async function fetchVisitorCountry({ signal } = {}) {
  try {
    const res = await fetch('/api/ui-control/visitor-geo', {
      credentials: 'include',
      cache: 'no-store',
      signal,
    });
    const payload = await res.json().catch(() => null);
    return payload?.data?.countryCode || null;
  } catch {
    return null;
  }
}

export async function saveSitePromotions(promotionsConfig) {
  const normalized = normalizePromotionsConfig(promotionsConfig);
  const token = getAuthToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(PROMOTIONS_ENDPOINT, {
    method: 'PUT',
    credentials: 'include',
    cache: 'no-store',
    headers,
    body: JSON.stringify({
      featureGroup: 'promotions',
      label: 'Website Promotional Banners & Popup Modals',
      isEnabled: true,
      config: normalized,
    }),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw Object.assign(new Error(payload?.message || `Failed to save promotions (${res.status})`), { status: res.status });
  }

  return normalizePromotionsConfig(payload?.data?.config || normalized);
}
