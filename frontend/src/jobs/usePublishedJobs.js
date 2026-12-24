import { useEffect, useState } from 'react';
import { getAuthToken } from '../utils/auth';

export default function usePublishedJobs(manage = false) {
  const endpoint = manage ? '/api/cms/jobs/manage' : '/api/cms/jobs';
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const current = result?.endpoint === endpoint ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false;
    async function loadJobs() {
      if (inFlight) return;
      inFlight = true;
      try {
        const token = manage ? getAuthToken() : '';
        const response = await fetch(endpoint, {
          cache: 'no-store', signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!response.ok) throw new Error('Could not load jobs.');
        const { data } = await response.json();
        if (!Array.isArray(data)) throw new Error('Could not load jobs.');
        if (!controller.signal.aborted) setResult({ endpoint, jobs: data, loadError: false });
      } catch {
        if (!controller.signal.aborted) setResult((previous) => ({
          endpoint, jobs: previous?.endpoint === endpoint ? previous.jobs : [], loadError: true,
        }));
      } finally {
        inFlight = false;
      }
    }
    loadJobs();
    const timer = window.setInterval(() => { if (!document.hidden) loadJobs(); }, 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [endpoint, manage, revision]);

  function updateJob(job, deletedId) {
    setResult((previous) => {
      const jobs = (previous?.endpoint === endpoint ? previous.jobs : []).filter(({ id }) => id !== (job?.id ?? deletedId));
      if (job) jobs.push(job);
      jobs.sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
      return { endpoint, jobs, loadError: false };
    });
  }

  return {
    jobs: current?.jobs ?? [], loading: !current, loadError: current?.loadError ?? false,
    updateJob, refresh: () => setRevision((value) => value + 1),
  };
}
