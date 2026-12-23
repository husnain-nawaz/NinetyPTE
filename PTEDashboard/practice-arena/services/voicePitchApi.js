import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

async function requestPitchResult(url, { result, signal } = {}) {
  const token = getAuthToken();
  const response = await fetchWithServiceRetry(url, {
    method: result ? 'POST' : 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(result && { 'Content-Type': 'application/json' }),
    },
    body: result ? JSON.stringify(result) : undefined,
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.message || 'The voice pitch result is unavailable. Please try again.');
  }
  return payload.data;
}

export function fetchLatestVoicePitchResult(signal) {
  return requestPitchResult('/api/practice/voice-pitch/results/latest', { signal });
}

export function saveVoicePitchResult(result, signal) {
  return requestPitchResult('/api/practice/voice-pitch/results', { result, signal });
}
