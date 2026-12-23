import { getAuthToken } from '../../../frontend/src/utils/auth';

export async function subscriptionRequest(path, data, signal) {
  const token = getAuthToken();
  const timeout = AbortSignal.timeout(15_000);
  const response = await fetch(path, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers: { ...(data !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }).catch(() => null);
  const payload = await response?.json().catch(() => null);
  if (!response?.ok || !payload?.success) throw new Error(payload?.message || 'Could not reach checkout. Please try again.');
  return payload.data;
}
