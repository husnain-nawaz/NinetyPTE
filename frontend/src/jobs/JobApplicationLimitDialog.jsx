import { useId, useLayoutEffect, useRef } from 'react';
import { Mail, Phone, X } from 'lucide-react';
import { JOB_APPLICATION_LIMIT, JOB_SOCIAL_FIELDS } from '../../../backend/shared/jobListings.js';
import JobSocialLinks from './JobSocialLinks';
import { jobApplicationMailto } from './pteJobs';

const contactLink = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-theme-primary hover:bg-theme-accent-soft focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:text-theme-dark-accent';

export default function JobApplicationLimitDialog({ job, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const hasContact = job.email || job.phone || JOB_SOCIAL_FIELDS.some(({ name }) => job[name]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md overflow-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-zinc-700">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-extrabold">Application limit reached</h2>
          <p className="mt-1 text-sm wrap-anywhere text-slate-600 dark:text-zinc-400">{job.title} · {job.company}</p>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-theme-primary dark:hover:bg-zinc-800"><X aria-hidden="true" className="size-5" /></button>
      </div>
      <div className="space-y-4 p-5 text-sm">
        <p>This job has reached its limit of {JOB_APPLICATION_LIMIT} applications. Applications are closed for now.</p>
        {hasContact && <div className="space-y-2">
          <h3 className="font-bold">Contact {job.company}</h3>
          {(job.email || job.phone) && <div className="flex flex-wrap gap-2">
            {job.email && <a className={contactLink} href={jobApplicationMailto(job, `Inquiry about ${job.title}`)}><Mail aria-hidden="true" className="size-4 shrink-0" /><span className="wrap-anywhere">{job.email}</span></a>}
            {job.phone && <a className={contactLink} href={`tel:${job.phone}`}><Phone aria-hidden="true" className="size-4 shrink-0" />{job.phone}</a>}
          </div>}
          <JobSocialLinks job={job} />
        </div>}
      </div>
    </dialog>
  );
}
