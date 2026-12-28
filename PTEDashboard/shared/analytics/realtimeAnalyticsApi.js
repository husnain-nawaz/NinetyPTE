import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

async function requestStats(path, signal) {
  const token = getAuthToken();
  const requestSignal = signal ?? AbortSignal.timeout(25_000);
  const response = await fetchWithServiceRetry(`/api/stats${path}`, {
    credentials: 'include', cache: 'no-store', signal: requestSignal,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true || !payload.data) {
    throw Object.assign(new Error('Unable to load practice analytics.'), { status: response.status });
  }
  return payload.data;
}

export const fetchSitePracticeActivity = (track, signal) => requestStats(
  `/practice-activity?${new URLSearchParams({ track })}`, signal,
);

/**
 * Fetches live database-computed Home & Performance Analytics for the active user & track.
 */
export async function fetchRealtimeAnalytics({
  track = 'academic',
  timeframe = 'Last 30 days',
  questionFilter = 'All Questions',
  homeTimeframe = 'All',
  includeDailyPractice = false,
  signal,
} = {}) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const params = new URLSearchParams({
    track: safeTrack,
    timeframe,
    questionFilter,
    homeTimeframe,
    tzOffsetMin: String(new Date().getTimezoneOffset()),
  });
  if (includeDailyPractice) params.set('dailyPractice', '1');
  const data = await requestStats(`/realtime?${params}`, signal);
  if (data.track !== safeTrack) throw new Error('Practice analytics returned a different exam track.');
  return data;
}
