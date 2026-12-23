import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

/**
 * Fetches live database-computed Home & Performance Analytics for the active user & track.
 */
export async function fetchRealtimeAnalytics({
  track = 'academic',
  timeframe = 'Last 30 days',
  questionFilter = 'All Questions',
  homeTimeframe = 'All',
  signal,
} = {}) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const params = new URLSearchParams({
    track: safeTrack,
    timeframe,
    questionFilter,
    homeTimeframe,
    today: localToday,
    tzOffsetMin: String(now.getTimezoneOffset()),
  });

  const token = getAuthToken();
  const res = await fetchWithServiceRetry(`/api/analytics/realtime?${params.toString()}`, {
    credentials: 'include',
    cache: 'no-store',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    signal,
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.message || 'Unable to load real-time analytics.');
  }
  return payload?.data || null;
}
