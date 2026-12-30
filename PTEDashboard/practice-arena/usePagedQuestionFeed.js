import { useCallback, useEffect, useRef, useState } from 'react';

export default function usePagedQuestionFeed(enabled, loadPage, { reuseMs = 0 } = {}) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(null);
  const request = useRef(null);
  const recent = useRef(null);

  const read = useCallback((offset = 0) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    recent.current = null;
    setPage(previous => ({ loadPage, loading: true, nextOffset: previous?.loadPage === loadPage ? previous.nextOffset : null }));
    loadPage({ offset, signal: controller.signal }).then(next => {
      if (controller.signal.aborted) return;
      setRows(previous => {
        if (!offset) return next.items;
        const seen = new Set(previous.map(row => row.id));
        return [...previous, ...next.items.filter(item => !seen.has(item.id))];
      });
      if (reuseMs) recent.current = { loadPage, until: Date.now() + reuseMs };
      setPage({ loadPage, nextOffset: next.nextOffset });
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if ([401, 403, 404].includes(failure.status)) setRows([]);
      setPage(previous => ({ ...previous, loading: false, error: failure.message }));
    });
  }, [loadPage, reuseMs]);

  useEffect(() => {
    // Reuse only an explicitly opted-in feed for this exact question. Community
    // responses and reply threads must be revalidated on every new opening.
    const sameFeed = recent.current?.loadPage === loadPage;
    if (!sameFeed) {
      setRows(previous => previous.length ? [] : previous);
      setPage(null);
    }
    if (!enabled) return;
    if (!sameFeed || recent.current.until <= Date.now()) read();
    return () => request.current?.abort();
  }, [enabled, loadPage, read]);

  const current = page?.loadPage === loadPage ? page : null;
  const loading = enabled && (!current || Boolean(current.loading));
  return {
    rows: current ? rows : [], setRows, loading, error: current?.error, hasMore: current?.nextOffset != null,
    refresh: () => read(), loadMore: () => { if (!loading && current?.nextOffset != null) read(current.nextOffset); },
  };
}
