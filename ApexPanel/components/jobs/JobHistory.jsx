import { useEffect, useId, useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import { formatUtcTimestamp } from '../adminCalendarDates';

const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';

export function jobActorLabel(actorId, actorName) {
  if (Number(actorId) === 0) return 'System';
  return actorName ? `${actorName} (#${actorId})` : `Account #${actorId}`;
}

export default function JobHistory({ jobId }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  const url = `/api/cms/jobs/${encodeURIComponent(jobId)}/history?page=${page}`;
  const response = result?.url === url && result.retry === retry ? result : null;
  const loading = !response;

  useEffect(() => {
    if (!open) return;
    const request = new AbortController();
    apiRequest(url, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResult({ url, retry, data });
    }, (error) => {
      if (!request.signal.aborted) setResult({ url, retry, error: error.message || 'Could not load job history.' });
    });
    return () => request.abort();
  }, [open, url, retry]);

  function toggle() {
    if (!open) {
      setPage(1);
      setRetry((count) => count + 1);
    }
    setOpen(!open);
  }

  return <>
    <button type="button" aria-label="Job history" title="Job history" aria-expanded={open} aria-controls={panelId}
      className={`${button} max-sm:size-11 max-sm:px-0`} onClick={toggle}>
      <History aria-hidden="true" className="size-4" /><span className="hidden sm:inline">History</span>
    </button>
    <section id={panelId} hidden={!open} aria-busy={loading} aria-label="Job history"
      className="min-w-0 basis-full space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-900">
      {open && <>
        <h3 className="text-sm font-bold">Job history</h3>
        {loading ? <ListRowsSkeleton label="Loading job history" /> : response.error ? <div className="space-y-2">
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{response.error}</p>
          <button type="button" className={button} onClick={() => setRetry((count) => count + 1)}>Retry</button>
        </div> : response.data.items.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-zinc-400">No history recorded for this job.</p>
        ) : <ol className="divide-y divide-slate-200 dark:divide-zinc-700">
          {response.data.items.map((event) => <li key={event.id} className="space-y-1 py-2 text-sm wrap-anywhere">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-semibold">{event.title}</span>
              <time dateTime={event.createdAt} className="text-xs text-slate-600 dark:text-zinc-400">{formatUtcTimestamp(event.createdAt)}</time>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-400">{jobActorLabel(event.actorId, event.actorName)}</p>
            <p>{event.message}</p>
            {event.reason && <dl className="rounded-lg bg-white p-2 dark:bg-zinc-800">
              <dt className="text-xs font-semibold">Reason</dt>
              <dd className="mt-0.5 whitespace-pre-wrap">{event.reason}</dd>
            </dl>}
          </li>)}
        </ol>}
        {(page > 1 || response?.data?.hasMore) && <nav aria-label="Job history pages" className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={page === 1 || loading} onClick={() => setPage((current) => current - 1)}>
            <ChevronLeft aria-hidden="true" className="size-4" /> Newer
          </button>
          <button type="button" className={button} disabled={!response?.data?.hasMore} onClick={() => setPage((current) => current + 1)}>
            Older <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </nav>}
      </>}
    </section>
  </>;
}
