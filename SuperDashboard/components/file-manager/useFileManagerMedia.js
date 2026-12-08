import { useEffect, useState } from 'react';
import { fetchFileManagerMedia } from './fileManagerMedia';

export default function useFileManagerMedia(purpose, { advanced = false } = {}) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [refreshedAt, setRefreshedAt] = useState(null);

  useEffect(() => {
    const request = new AbortController();
    let running = false;
    const load = async () => {
      if (running || request.signal.aborted) return;
      running = true;
      try {
        const data = await fetchFileManagerMedia({ signal: request.signal, purpose, advanced });
        if (request.signal.aborted) return;
        setFiles(data);
        setError('');
        if (advanced) setRefreshedAt(new Date());
      } catch (failure) {
        if (!request.signal.aborted) setError(failure.message || 'Could not load media files.');
      } finally {
        running = false;
        if (!request.signal.aborted) setLoading(false);
      }
    };
    load();
    const timer = advanced ? window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 60_000) : null;
    return () => {
      request.abort();
      if (timer !== null) window.clearInterval(timer);
    };
  }, [purpose, revision, advanced]);

  const refresh = () => {
    setError('');
    setLoading(true);
    setRevision((previous) => previous + 1);
  };

  const removeFile = (id) => {
    setFiles((previous) => previous?.filter((file) => file.assetId !== id) ?? null);
    refresh();
  };

  return { files, loading, error, refresh, refreshedAt, removeFile };
}
