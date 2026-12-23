import { useEffect, useReducer, useState } from 'react';
import { fetchPublishedPuckPages } from './puckPageApi';

export default function usePublishedPuckPages({ includeDrafts = false, includeKeyphrases = false, refreshKey = 0 } = {}) {
  const [request, refresh] = useReducer((count) => count + 1, 0);
  const [result, setResult] = useState({ pages: [], request: -1 });

  useEffect(() => {
    const controller = new AbortController();
    fetchPublishedPuckPages(controller.signal, includeDrafts, includeKeyphrases).then((pages) => {
      if (!controller.signal.aborted) setResult({ pages: Array.isArray(pages) ? pages : [], request });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult((previous) => ({ ...previous, error, request }));
    });
    return () => controller.abort();
  }, [includeDrafts, includeKeyphrases, refreshKey, request]);

  useEffect(() => {
    const next = result.pages.reduce((earliest, { status, publishedAt }) => (
      status === 'scheduled' ? Math.min(earliest, Date.parse(publishedAt)) : earliest
    ), Infinity);
    if (!Number.isFinite(next)) return;
    const remaining = next - Date.now();
    const timer = window.setTimeout(refresh, Math.min(remaining > 0 ? remaining + 500 : 15_000, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [result.pages]);

  return { pages: result.pages, pending: result.request !== request, error: result.error, refresh };
}
