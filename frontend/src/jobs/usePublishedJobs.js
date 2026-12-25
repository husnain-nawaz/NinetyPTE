import { useEffect, useState } from 'react';
import { getAuthToken } from '../utils/auth';
import { readRetryAfterMs } from '../utils/fetchWithServiceRetry';
import pollJobData from './pollJobData';

const refreshMs = 30_000;

export default function usePublishedJobs(manage = false, { retry = false, enabled = true } = {}) {
  const endpoint = manage ? '/api/cms/jobs/manage' : '/api/cms/jobs';
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const current = result?.endpoint === endpoint ? result : null;

  useEffect(() => {
    if (!enabled) return;
    async function readJobs(signal) {
      const token = manage ? getAuthToken() : '';
      const response = await fetch(endpoint, {
        cache: 'no-store', signal,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) throw Object.assign(new Error('Could not load jobs.'), { retryAfterMs: readRetryAfterMs(response) });
      const { data } = await response.json();
      if (!Array.isArray(data)) throw new Error('Could not load jobs.');
      return data;
    }

    function showJobs(jobs) {
      setResult({ endpoint, jobs, loadError: false });
    }

    if (retry) return pollJobData(readJobs, showJobs, { refreshMs });

    const controller = new AbortController();
    let inFlight = false;
    async function loadJobs() {
      if (inFlight) return;
      inFlight = true;
      try {
        const jobs = await readJobs(controller.signal);
        if (!controller.signal.aborted) showJobs(jobs);
      } catch {
        if (!controller.signal.aborted) setResult((previous) => ({
          endpoint, jobs: previous?.endpoint === endpoint ? previous.jobs : [], loadError: true,
        }));
      } finally {
        inFlight = false;
      }
    }
    loadJobs();
    const timer = window.setInterval(() => { if (!document.hidden) loadJobs(); }, refreshMs);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [enabled, endpoint, manage, retry, revision]);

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
