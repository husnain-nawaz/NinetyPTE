import { useEffect, useState } from 'react';
import { fetchFileManagerMedia } from './fileManagerMedia';

export default function useFileManagerMedia(purpose) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    fetchFileManagerMedia({ signal: request.signal, purpose }).then((data) => {
      if (!request.signal.aborted) setFiles(data);
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message || 'Could not load media files.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [purpose, revision]);

  const refresh = () => {
    setError('');
    setLoading(true);
    setRevision((previous) => previous + 1);
  };

  return { files, loading, error, refresh };
}
