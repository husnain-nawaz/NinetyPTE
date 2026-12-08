import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchTrackQuestions } from '../../services/superAdminApi';

const PAGE_SIZE = 30;

async function fetchPage(filters, signal, beforeId) {
  const items = await fetchTrackQuestions({ ...filters, signal, beforeId, limit: PAGE_SIZE + 1 });
  return { items: items.slice(0, PAGE_SIZE), hasMore: items.length > PAGE_SIZE };
}

export default function useSavedQuestions({ track, skill, taskSlug, questionCode, search, difficulty, status, prediction }) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const requestRef = useRef(null);
  const filters = useMemo(() => ({
    track, skill, taskSlug, questionCode, search, difficulty, status, prediction,
  }), [track, skill, taskSlug, questionCode, search, difficulty, status, prediction]);
  const key = JSON.stringify([filters, revision]);
  const page = result?.key === key ? result : null;

  useEffect(() => {
    const request = new AbortController();
    requestRef.current = request;
    const timer = window.setTimeout(async () => {
      try {
        const data = await fetchPage(filters, request.signal);
        if (!request.signal.aborted) setResult({ key, ...data, error: '', loadingMore: false });
      } catch (error) {
        if (!request.signal.aborted) {
          setResult({ key, items: [], hasMore: false, error: error.message || 'Could not load questions.', loadingMore: false });
        }
      }
    }, filters.search ? 200 : 0);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [filters, key]);

  const loadMore = async () => {
    const request = requestRef.current;
    if (!page?.hasMore || page.loadingMore || !request || request.signal.aborted) return;
    setResult({ ...page, error: '', loadingMore: true });
    try {
      const data = await fetchPage(filters, request.signal, page.items.at(-1).id);
      if (!request.signal.aborted) setResult({ key, items: [...page.items, ...data.items], hasMore: data.hasMore, error: '', loadingMore: false });
    } catch (error) {
      if (!request.signal.aborted) setResult({ ...page, error: error.message || 'Could not load more questions.', loadingMore: false });
    }
  };

  return {
    items: page?.items,
    loading: !page,
    loadingMore: page?.loadingMore,
    error: page?.error,
    hasMore: page?.hasMore,
    loadMore,
    refresh: () => setRevision((value) => value + 1),
  };
}
