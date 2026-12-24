import { useCallback, useEffect, useState } from 'react';
import { JOB_RESUME_FOLDER } from '../../../backend/shared/jobListings.js';
import { fetchFileManagerStorageFolders } from './fileManagerMedia';
import { buildStorageTree } from './fileManagerStorage';

export default function useFileManagerStorage(enabled, showJobResumes) {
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
          const parent = '/media-storage';
          const folders = showJobResumes ? [
            ...data.folders.map((item) => item.id === parent ? { ...item, children: [...item.children, JOB_RESUME_FOLDER] } : item),
            { id: JOB_RESUME_FOLDER, label: 'Jobs', parentId: parent, children: [], counts: {} },
          ] : data.folders;
          setStorage({ tree: buildStorageTree(folders), checkedAt: new Date(data.checkedAt) });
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
  }, [enabled, revision, showJobResumes]);

  return { ...storage, error, refresh };
}
