import { useCallback, useEffect, useRef, useState } from 'react';

export default function usePagedQuestionFeed(enabled, loadPage) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);

  const read = useCallback((offset = 0) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    loadPage({ offset, signal: controller.signal }).then(next => {
      if (controller.signal.aborted) return;
      setRows(previous => {
        if (!offset) return next.items;
        const seen = new Set(previous.map(row => row.id));
        return [...previous, ...next.items.filter(item => !seen.has(item.id))];
      });
      setPage(next);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
  }, [loadPage]);

  useEffect(() => {
    if (!enabled) return;
    setRows([]);
    setPage(null);
    read();
    return () => request.current?.abort();
  }, [enabled, read]);

  return {
    rows, setRows, loading, error, hasMore: page?.nextOffset != null,
    refresh: () => read(), loadMore: () => { if (!loading && page?.nextOffset != null) read(page.nextOffset); },
  };
}
