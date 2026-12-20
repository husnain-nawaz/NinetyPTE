import { useEffect, useState } from 'react';
import { fetchFileManagerPage, fetchFileManagerUsageCounts } from './fileManagerMedia';

export const FILE_PAGE_SIZES = [12, 24, 48];

export default function useFileManagerPage(purpose, canReadUsage) {
  const [filters, setFilters] = useState({ query: '', sort: 'newest', usage: 'all' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(FILE_PAGE_SIZES[0]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [usageResult, setUsageResult] = useState(null);
  const search = filters.query.trim().slice(0, 150);
  const [settledSearch, setSettledSearch] = useState(search);
  const { sort, usage } = filters;
  const usageKey = JSON.stringify([purpose, search, revision]);
  const collectionKey = JSON.stringify([usageKey, sort, usage, pageSize]);
  const pageKey = JSON.stringify([collectionKey, page]);
  const current = result?.key === pageKey ? result : null;
  const counts = usageResult?.key === usageKey ? usageResult.counts : null;

  useEffect(() => {
    const timeout = window.setTimeout(() => setSettledSearch(search), search ? 200 : 0);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    if (search !== settledSearch) return;
    const request = new AbortController();
    fetchFileManagerPage({ purpose, page, pageSize, sort, search, usage, signal: request.signal }).then((data) => {
      if (request.signal.aborted) return;
      setResult({ key: pageKey, collectionKey, data });
      if (data.usageCounts) setUsageResult({ key: usageKey, counts: data.usageCounts });
    }).catch((error) => {
      if (!request.signal.aborted) setResult({ key: pageKey, error: error.message || 'Could not load media files.' });
    });
    return () => request.abort();
  }, [purpose, page, pageSize, sort, search, settledSearch, usage, pageKey, usageKey, collectionKey]);

  const readyForUsage = canReadUsage && Boolean(current?.data) && usage === 'all';
  useEffect(() => {
    if (!readyForUsage || counts) return;
    const request = new AbortController();
    fetchFileManagerUsageCounts({ purpose, search, signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setUsageResult({ key: usageKey, counts: data });
    }).catch(() => {});
    return () => request.abort();
  }, [counts, purpose, search, readyForUsage, usageKey]);

  return {
    files: current?.data?.items ?? null,
    data: current?.data ?? (result?.collectionKey === collectionKey ? result.data : undefined),
    loading: !current,
    error: current?.error || '',
    page: current?.data?.page ?? page,
    pageSize,
    filters,
    counts,
    onFilterChange: (change) => {
      setFilters((previous) => ({ ...previous, ...change }));
      setPage(1);
    },
    onPageChange: setPage,
    onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
    refresh: () => setRevision((previous) => previous + 1),
  };
}
