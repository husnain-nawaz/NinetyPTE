import { getAuthToken } from '../utils/auth';
import { fetchWithServiceRetry } from '../utils/fetchWithServiceRetry';
import { createDefaultSitePromotionsConfig, normalizePromotionsConfig } from './promoPresets';

const PROMOTIONS_ENDPOINT = '/api/ui-control/site_promotions';

export async function fetchSitePromotions({ signal } = {}) {
  const res = await fetchWithServiceRetry(`${PROMOTIONS_ENDPOINT}?visitorGeo=1`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (res.status === 404) {
    return { config: createDefaultSitePromotionsConfig() };
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.message || `Failed to load promotions (${res.status})`);
  }

  return {
    config: normalizePromotionsConfig(payload?.data?.config || {}),
    visitorGeo: payload?.data?.visitorGeo,
  };
}

export async function fetchAccountPromotionDiscounts(query, signal) {
  const token = getAuthToken();
  const response = await fetchWithServiceRetry(`${PROMOTIONS_ENDPOINT}/eligible?${query}`, {
    credentials: 'include',
    cache: 'no-store',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success || !Array.isArray(payload.data)) {
    throw Object.assign(new Error(payload?.message || 'Promotion eligibility could not be loaded.'), { status: response.status });
  }
  return payload.data;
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
