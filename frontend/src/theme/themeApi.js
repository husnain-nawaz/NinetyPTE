import { getAuthToken } from '../utils/auth';
import { fetchWithServiceRetry } from '../utils/fetchWithServiceRetry';
import { createDefaultSiteThemeConfig, normalizeSiteThemeConfig } from './themePresets';

const THEME_ENDPOINT = '/api/ui-control/site_theme';

export async function fetchSiteTheme({ signal } = {}) {
  const res = await fetchWithServiceRetry(THEME_ENDPOINT, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (res.status === 404) {
    return createDefaultSiteThemeConfig();
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.message || `Failed to load website theme (${res.status})`);
  }
  return normalizeSiteThemeConfig(payload?.data?.config || {});
}

export async function saveSiteTheme(siteThemeConfig) {
  const normalized = normalizeSiteThemeConfig(siteThemeConfig);
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(THEME_ENDPOINT, {
    method: 'PUT',
    credentials: 'include',
    cache: 'no-store',
    headers,
    body: JSON.stringify({
      featureGroup: 'theme',
      label: 'Website Theme & Dark Mode Configuration',
      isEnabled: true,
      config: normalized,
    }),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw Object.assign(new Error(payload?.message || `Failed to save website theme (${res.status})`), { status: res.status });
  }

  return normalizeSiteThemeConfig(payload?.data?.config || normalized);
}
