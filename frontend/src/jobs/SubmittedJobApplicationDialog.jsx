import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { ListRowsSkeleton } from '../components/common/LoadingSkeleton';
import { jobApplicationPath, jobRequest } from './jobApplicationApi';
import PrivateResumePreview from './PrivateResumePreview';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export default function SubmittedJobApplicationDialog({ job, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [application, setApplication] = useState(null);
  const [error, setError] = useState('');
  const [showResume, setShowResume] = useState(false);
  const url = jobApplicationPath(job.id) + '/my-application';

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    jobRequest(url, { cache: 'no-store', signal: request.signal }).then((data) => {
      if (request.signal.aborted) return;
      if (data) setApplication(data);
      else setError('Could not load your application.');
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message || 'Could not load your application.');
    });
    return () => request.abort();
  }, [url]);

  const details = application && [
    ['Full name', application.name], ['Account email', application.email], ['Contact phone', application.phone],
    ['Experience', application.experience], ['PTE score', application.pteScore],
    ['Submitted', application.createdAt && dateFormat.format(new Date(application.createdAt))],
  ];

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100">
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-zinc-700">
          <div className="min-w-0 wrap-anywhere">
            <h2 id={titleId} className="text-lg font-extrabold">Your application</h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400">{application?.jobTitle || job.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close application preview" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-theme-primary dark:hover:bg-zinc-800"><X aria-hidden="true" className="size-5" /></button>
        </header>
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {error ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
            : !details ? <ListRowsSkeleton label="Loading your application" /> : <>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {details.filter(([, value]) => value).map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3 wrap-anywhere dark:bg-zinc-900">
                    <dt className="text-xs text-slate-600 dark:text-zinc-400">{label}</dt>
                    <dd className="mt-1 font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              {application.notes && <section className="space-y-1">
                <h3 className="text-sm font-bold">Cover note</h3>
                <p className="whitespace-pre-wrap wrap-anywhere text-sm text-slate-700 dark:text-zinc-300">{application.notes}</p>
              </section>}
              {application.hasResume && <section aria-label="Submitted CV" className="space-y-3">
                <button type="button" aria-expanded={showResume} onClick={() => setShowResume((show) => !show)}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:hover:bg-zinc-800">
                  <Eye aria-hidden="true" className="size-4" />{showResume ? 'Hide CV' : 'Preview CV'}
                </button>
                {showResume && <div className="flex h-[min(55dvh,26rem)] min-h-56">
                  <PrivateResumePreview file={{ url: url + '/resume', name: 'Submitted CV' }} />
                </div>}
              </section>}
            </>}
        </div>
      </div>
    </dialog>
  );
}
