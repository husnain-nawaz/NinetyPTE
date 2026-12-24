import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { jobApplicationMailto } from '../../../frontend/src/jobs/pteJobs.js';
import { apiRequest } from '../../services/adminApiRequest';

const control = 'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';

export default function JobApplicationsDialog({ job, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/api/cms/jobs/${encodeURIComponent(job.id)}/applications?page=${page}`, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message || 'Could not load applications.'); });
    return () => controller.abort();
  }, [job.id, page]);

  function changePage(next) {
    setResult(null);
    setError('');
    setPage(next);
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100">
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-zinc-700">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 id={titleId} className="text-lg font-extrabold">Applications</h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400">{job.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close applications" className={`${control} w-11 shrink-0 px-0`}><X aria-hidden="true" className="size-5" /></button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4">
          {error ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
            : !result ? <ListRowsSkeleton label="Loading applications" />
              : result.items.length === 0 ? <p role="status" className="text-sm text-slate-600 dark:text-zinc-400">No applications yet.</p>
                : <ul className="space-y-3" aria-label="Job applicants">
                  {result.items.map((application) => <li key={application.userId} className="space-y-2 rounded-xl border border-slate-200 p-3 [overflow-wrap:anywhere] dark:border-zinc-700">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-bold">{application.name}</p>
                      <time dateTime={application.createdAt} className="text-xs text-slate-600 dark:text-zinc-400">{new Date(application.createdAt).toLocaleDateString()}</time>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <a href={jobApplicationMailto(application)} className="text-theme-primary hover:underline dark:text-theme-dark-accent">{application.email}</a>
                      <a href={`tel:${application.phone}`} className="hover:underline">{application.phone}</a>
                      {application.experience && <span>{application.experience} experience</span>}
                      {application.pteScore && <span>{application.pteScore}</span>}
                    </div>
                    {application.notes && <p className="text-sm whitespace-pre-line text-slate-700 dark:text-zinc-300">{application.notes}</p>}
                  </li>)}
                </ul>}
        </div>
        {result?.totalPages > 1 && <nav aria-label="Application pages" className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-sm dark:border-zinc-700">
          <button type="button" disabled={page <= 1} className={control} onClick={() => changePage(page - 1)}>Previous</button>
          <span>Page {page} of {result.totalPages}</span>
          <button type="button" disabled={page >= result.totalPages} className={control} onClick={() => changePage(page + 1)}>Next</button>
        </nav>}
      </div>
    </dialog>
  );
}
