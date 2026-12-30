import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

export async function subscriptionRequest(path, data, signal) {
  const token = getAuthToken();
  const readOnly = data === undefined || path === '/api/promo/coupons/validate' || path === '/api/promo/coupons/offers/available';
  const response = await fetchWithServiceRetry(path, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers: { ...(data !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal,
  }, { readOnly, timeoutMs: 15_000 }).catch(() => null);
  const payload = await response?.json().catch(() => null);
  if (!response?.ok || !payload?.success) {
    throw Object.assign(new Error(payload?.message || 'Could not reach checkout. Please try again.'), { status: response?.status });
  }
  return payload.data;
}
