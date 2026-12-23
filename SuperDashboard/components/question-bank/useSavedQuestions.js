import { useEffect, useMemo, useState } from 'react';
import { fetchTrackQuestions } from '../../services/superAdminApi';

const transientStatuses = new Set([502, 503, 504]);
const retryDelays = [1000, 2000, 4000, 8000, 15000];

export default function useSavedQuestions({
  track, skill, taskSlug, questionCode, search, difficulty, status, prediction, questionView, dateOrder, dateFrom, dateThrough,
}) {
  const filters = useMemo(() => ({
    track, skill, taskSlug, questionCode, search, difficulty, status, prediction,
    duplicatesOnly: questionView === 'duplicates',
    linkStatus: questionView === 'duplicates' ? undefined : questionView,
    dateOrder, dateFrom, dateThrough,
  }), [track, skill, taskSlug, questionCode, search, difficulty, status, prediction, questionView, dateOrder, dateFrom, dateThrough]);
  const filterKey = JSON.stringify(filters);
  const [selection, setSelection] = useState({ filterKey, page: 1, pageSize: 10, revision: 0 });
  const [result, setResult] = useState(null);

  const { pageSize, revision } = selection;
  const requestedPage = selection.filterKey === filterKey ? selection.page : 1;
  if (selection.filterKey !== filterKey) setSelection({ ...selection, filterKey, page: 1 });

  const key = JSON.stringify([filterKey, requestedPage, pageSize, revision]);
  const current = result?.key === key ? result : null;
  const loading = !current;
  const error = current?.error || '';
  const data = result?.data;
  const page = current && !error ? data.page : requestedPage;

  useEffect(() => {
    const request = new AbortController();
    let retry = 0;
    let timer = window.setTimeout(loadQuestions, filters.search ? 200 : 0);

    async function loadQuestions() {
      try {
        const data = await fetchTrackQuestions({ ...filters, page: requestedPage, pageSize, signal: request.signal });
        if (!request.signal.aborted) setResult({ key, data, error: '' });
      } catch (failure) {
        if (request.signal.aborted) return;
        const transient = transientStatuses.has(failure.status);
        if (transient && retry < retryDelays.length) {
          timer = window.setTimeout(loadQuestions, retryDelays[retry]);
          retry += 1;
          return;
        }
        const message = transient
          ? 'The Question Bank is temporarily unavailable. Use Refresh to try again.'
          : failure.message || 'Could not load questions.';
        setResult((previous) => ({ ...previous, key, error: message }));
      }
    }

    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [filters, key, pageSize, requestedPage]);

  return {
    items: loading || error ? [] : data.items,
    data,
    loading,
    error,
    pageNumber: page,
    pageSize,
    changePage: (nextPage) => setSelection((previous) => ({ ...previous, page: nextPage })),
    changePageSize: (nextSize) => setSelection((previous) => ({ ...previous, page: 1, pageSize: nextSize })),
    refresh: (nextPage = page) => setSelection((previous) => ({ ...previous, page: nextPage, revision: previous.revision + 1 })),
  };
}
