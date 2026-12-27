import { getAuthToken } from '../../../frontend/src/utils/auth';
async function requestStats(path, signal) {
  const token = getAuthToken();
  const response = await fetch(`/api/stats${path}`, {
    credentials: 'include', cache: 'no-store', signal,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true || !payload.data) {
    throw Object.assign(new Error('Unable to load practice analytics.'), { status: response.status });
  }
  return payload.data;
}

export const fetchSitePracticeActivity = (signal) => requestStats('/practice-activity', signal);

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
  const params = new URLSearchParams({
    track: safeTrack,
    timeframe,
    questionFilter,
    homeTimeframe,
    tzOffsetMin: String(new Date().getTimezoneOffset()),
  });
  return requestStats(`/realtime?${params}`, signal);
}
