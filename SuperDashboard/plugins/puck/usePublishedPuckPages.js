import { useEffect, useReducer, useState } from 'react';
import { fetchPublishedPuckPages } from './puckPageApi';

export default function usePublishedPuckPages() {
  const [request, refresh] = useReducer((count) => count + 1, 0);
  const [result, setResult] = useState({ pages: [], request: -1 });

  useEffect(() => {
    const controller = new AbortController();
    fetchPublishedPuckPages(controller.signal).then((pages) => {
      if (!controller.signal.aborted) setResult({ pages: Array.isArray(pages) ? pages : [], request });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult((previous) => ({ ...previous, error, request }));
    });
    return () => controller.abort();
  }, [request]);

  return { pages: result.pages, pending: result.request !== request, error: result.error, refresh };
}
