import { useCallback, useEffect, useState } from 'react';
import { fetchFileManagerStorageFolders } from './fileManagerMedia';
import { buildStorageTree } from './fileManagerStorage';

export default function useFileManagerStorage(enabled) {
  const [storage, setStorage] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((previous) => previous + 1), []);

  useEffect(() => {
    if (!enabled) {
      setStorage(null);
      setError('');
      setRevision(0);
      return;
    }
    const request = new AbortController();
    let loading = false;
    const load = async (refreshStorage) => {
      if (loading || request.signal.aborted) return;
      loading = true;
      setError('');
      try {
        const data = await fetchFileManagerStorageFolders({ signal: request.signal, refreshStorage });
        if (!request.signal.aborted) {
          setStorage({ tree: buildStorageTree(data.folders), checkedAt: new Date(data.checkedAt) });
          setError('');
        }
      } catch (failure) {
        if (!request.signal.aborted) setError(failure.message || 'Storage folders are unavailable.');
      } finally {
        loading = false;
      }
    };
    load(revision > 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, 60_000);
    return () => {
      request.abort();
      window.clearInterval(timer);
    };
  }, [enabled, revision]);

  return { ...storage, error, refresh };
}
