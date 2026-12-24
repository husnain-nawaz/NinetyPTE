import { getAuthToken } from '../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../frontend/src/utils/fetchWithServiceRetry';

export async function apiRequest(url, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const read = ['GET', 'HEAD'].includes((options.method ?? 'GET').toUpperCase());
  const res = await fetchWithServiceRetry(url, {
    credentials: 'include',
    cache: 'no-store',
    ...options,
    headers,
  }, { timeoutMs: read ? 20_000 : undefined });

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw Object.assign(new Error(payload?.message || `Request failed with status ${res.status}`), {
      status: res.status, details: payload?.details,
    });
  }
  return payload?.data;
}
