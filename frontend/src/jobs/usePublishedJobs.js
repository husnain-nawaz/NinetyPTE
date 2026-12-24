import { useEffect, useState } from 'react';

export default function usePublishedJobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadJobs() {
      try {
        const response = await fetch('/api/cms/jobs', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Could not load jobs.');
        const { data } = await response.json();
        if (!Array.isArray(data)) throw new Error('Could not load jobs.');
        if (controller.signal.aborted) return;
        const loadedIds = new Set(data.map(({ id }) => id));
        setJobs((current) => [...current.filter(({ id }) => !loadedIds.has(id)), ...data]);
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadJobs();
    return () => controller.abort();
  }, []);

  function addPublishedJob(job) {
    setJobs((current) => [job, ...current.filter(({ id }) => id !== job.id)]);
  }

  return { jobs, loading, loadError, addPublishedJob };
}
