import { useEffect, useState } from 'react';
import { fetchFileManagerPage, fetchFileManagerUsageCounts } from './fileManagerMedia';

export const FILE_PAGE_SIZES = [12, 24, 48];

export default function useFileManagerPage({ purpose, folder, uploadScope, canReadUsage, includeTrackUsage, refreshVersion, enabled = true, recycled = false }) {
  const [filters, setFilters] = useState({ query: '', sort: 'newest', usage: 'all' });
  const [navigation, setNavigation] = useState(null);
  const [pageSize, setPageSize] = useState(FILE_PAGE_SIZES[0]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [usageResult, setUsageResult] = useState(null);
  const search = filters.query.trim().slice(0, 150);
  const [settledSearch, setSettledSearch] = useState(search);
  const { sort, usage } = filters;
  const scope = JSON.stringify([purpose, folder, uploadScope]);
  const page = navigation?.scope === scope ? navigation.page : 1;
  const setPage = (number) => setNavigation({ scope, page: number });
  const usageKey = JSON.stringify([scope, search, revision, refreshVersion]);
  const collectionKey = JSON.stringify([usageKey, sort, usage, pageSize]);
  const pageKey = JSON.stringify([collectionKey, page]);
  const current = result?.key === pageKey ? result : null;
  const currentUsage = usageResult?.key === usageKey ? usageResult : null;

  useEffect(() => {
    const timeout = window.setTimeout(() => setSettledSearch(search), search ? 200 : 0);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    if (!enabled || search !== settledSearch) return;
    const request = new AbortController();
    fetchFileManagerPage({ purpose, folder, scope: uploadScope, recycled, includeTrackUsage, page, pageSize, sort, search, usage, signal: request.signal }).then((data) => {
      if (request.signal.aborted) return;
      setResult({ key: pageKey, collectionKey, usageKey, data });
      if (data.usageCounts) setUsageResult({ key: usageKey, counts: data.usageCounts });
    }).catch((error) => {
      if (!request.signal.aborted) setResult({ key: pageKey, error: error.message || (recycled ? 'Could not load the Recycle Bin.' : 'Could not load media files.') });
    });
    return () => request.abort();
  }, [enabled, recycled, purpose, folder, uploadScope, includeTrackUsage, page, pageSize, sort, search, settledSearch, usage, pageKey, usageKey, collectionKey]);

  const readyForUsage = enabled && canReadUsage && result?.usageKey === usageKey && usage === 'all';
  useEffect(() => {
    if (!readyForUsage || currentUsage) return;
    const request = new AbortController();
    fetchFileManagerUsageCounts({ purpose, folder, scope: uploadScope, search, signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setUsageResult({ key: usageKey, counts: data });
    }).catch(() => {
      if (!request.signal.aborted) setUsageResult({ key: usageKey, counts: null });
    });
    return () => request.abort();
  }, [currentUsage, purpose, folder, uploadScope, search, readyForUsage, usageKey]);

  return {
    files: current?.data?.items ?? null,
    data: current?.data ?? (result?.collectionKey === collectionKey ? result.data : undefined),
    loading: !current,
    error: current?.error || '',
    page: current?.data?.page ?? page,
    pageSize,
    filters,
    counts: currentUsage?.counts,
    countsLoading: canReadUsage && !currentUsage && (!current || readyForUsage),
    hasLoadedPage: Boolean(result),
    revision,
    onFilterChange: (change) => {
      setFilters((previous) => ({ ...previous, ...change }));
      setPage(1);
    },
    onPageChange: setPage,
    onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
    refresh: () => setRevision((previous) => previous + 1),
  };
}
