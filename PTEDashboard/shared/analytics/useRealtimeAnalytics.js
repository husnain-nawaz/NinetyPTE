import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchRealtimeAnalytics } from './realtimeAnalyticsApi';

export default function useRealtimeAnalytics({ track, timeframe, questionFilter, homeTimeframe }) {
  const [snapshot, setSnapshot] = useState(null);
  const request = useRef(null);

  const refresh = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const settle = (data) => {
      if (controller.signal.aborted) return;
      setSnapshot((previous) => (data || previous?.track !== track) ? { track, data } : previous);
    };
    fetchRealtimeAnalytics({ track, timeframe, questionFilter, homeTimeframe, signal: controller.signal })
      .then(settle)
      .catch(() => settle(null));
  }, [track, timeframe, questionFilter, homeTimeframe]);

  useEffect(() => {
    refresh();
    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'hidden') refresh();
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      request.current?.abort();
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  const current = snapshot?.track === track ? snapshot : null;
  return { realtime: current?.data ?? null, loading: !current, refresh };
}
