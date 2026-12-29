import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { ChevronLeft, ChevronRight, History, X } from 'lucide-react';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import { formatUtcTimestamp } from '../adminCalendarDates';

const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';

export function jobActorLabel(actorId, actorName, accountNumber) {
  if (Number(actorId) === 0) return 'System';
  if (!accountNumber) return actorName || 'Staff account';
  const number = formatAccountNumber(accountNumber);
  return actorName ? `${actorName} (${number})` : `Account ${number}`;
}

function JobHistoryDialog({ jobId, onClose }) {
  const dialogRef = useRef(null);
  const historyRef = useRef(null);
  const titleId = useId();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  const url = `/api/cms/jobs/${encodeURIComponent(jobId)}/history?page=${page}`;
  const response = result?.url === url && result.retry === retry ? result : null;
  const loading = !response;
  const showPagination = page > 1 || result?.showPagination;
  const canGoNewer = page > 1 && !loading;
  const canGoOlder = Boolean(response?.data?.hasMore);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    historyRef.current.scrollTop = 0;
  }, [page]);

  useEffect(() => {
    const request = new AbortController();
    apiRequest(url, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResult({ url, retry, data, showPagination: page > 1 || data.hasMore });
    }, (error) => {
      if (!request.signal.aborted) setResult((previous) => ({
        url, retry, error: error.message || 'Could not load job history.', showPagination: previous?.showPagination,
      }));
    });
    return () => request.abort();
  }, [url, page, retry]);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }} className="fixed inset-0 m-auto h-[min(38rem,calc(100svh-1.5rem))] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55 open:flex open:flex-col dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 dark:border-zinc-700 sm:px-5">
        <h2 id={titleId} className="text-lg font-bold">Job history</h2>
        <button type="button" aria-label="Close job history" onClick={onClose} className={`${button} w-11 shrink-0 px-0`}>
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div ref={historyRef} aria-busy={loading} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 [scrollbar-gutter:stable] sm:px-5">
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
            <p className="text-xs text-slate-600 dark:text-zinc-400">{jobActorLabel(event.actorId, event.actorName, event.actorAccountNumber)}</p>
            <p>{event.message}</p>
            {event.reason && <dl className="rounded-lg bg-slate-50 p-2 dark:bg-zinc-800">
              <dt className="text-xs font-semibold">Reason</dt>
              <dd className="mt-0.5 whitespace-pre-wrap">{event.reason}</dd>
            </dl>}
          </li>)}
        </ol>}
      </div>
      <nav aria-label="Job history pages"
        className={`flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-2.5 dark:border-zinc-700 sm:px-5 ${showPagination ? '' : 'invisible'}`}>
        <button type="button" className={`${button} aria-disabled:cursor-default aria-disabled:opacity-50`}
          aria-disabled={!canGoNewer} onClick={() => { if (canGoNewer) setPage(page - 1); }}>
          <ChevronLeft aria-hidden="true" className="size-4" /> Newer
        </button>
        <button type="button" className={`${button} aria-disabled:cursor-default aria-disabled:opacity-50`}
          aria-disabled={!canGoOlder} onClick={() => { if (canGoOlder) setPage(page + 1); }}>
          Older <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </nav>
    </dialog>
  );
}

export default function JobHistory({ jobId }) {
  const [open, setOpen] = useState(false);

  return <>
    <button type="button" aria-label="Job history" title="Job history" aria-haspopup="dialog"
      className={`${button} max-sm:size-11 max-sm:px-0`} onClick={() => setOpen(true)}>
      <History aria-hidden="true" className="size-4" /><span className="hidden sm:inline">History</span>
    </button>
    {open && <JobHistoryDialog key={jobId} jobId={jobId} onClose={() => setOpen(false)} />}
  </>;
}
