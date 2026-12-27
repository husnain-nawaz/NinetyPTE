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
        const previousItems = new Map(previous.map(row => [row.id, row]));
        const items = next.items.map(row => ({ ...row, replies: previousItems.get(row.id)?.replies ?? [] }));
        return offset ? [...previous, ...items.filter(item => !previousItems.has(item.id))] : items;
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
