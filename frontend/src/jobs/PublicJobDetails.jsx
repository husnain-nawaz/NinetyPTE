import { useEffect, useRef, useState } from 'react';
import { Briefcase, CheckCircle2, Eye, Mail, MapPin, Phone, Send, X } from 'lucide-react';
import { LoadingSkeleton, Shimmer } from '../components/common/LoadingSkeleton';
import JobSocialLinks from './JobSocialLinks';
import { formatJobPosted, jobApplicationMailto } from './pteJobs.js';

const contactAction = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800';
const iconAction = `${contactAction} w-11 shrink-0`;
const applicationActions = 'flex w-56 max-w-full shrink-0 items-center gap-2';
const applyButtonSize = 'h-11 min-w-0 flex-1 rounded-xl';

export function PublicJobDetailsSkeleton() {
  return (
    <LoadingSkeleton label="Loading job details">
      <div className="space-y-3 rounded-t-2xl border-b border-slate-200 bg-theme-accent-soft/70 p-4 sm:p-5 dark:border-zinc-800 dark:bg-theme-primary/15">
        <Shimmer className="h-6 w-24" />
        <Shimmer className="h-6 w-3/5" />
        <Shimmer className="h-4 w-1/3" />
        <div className="flex gap-2 pt-1">
          <Shimmer className="h-11 w-56 max-w-full shrink-0 rounded-xl" />
          <Shimmer className="size-11 rounded-xl" />
        </div>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Shimmer className="h-14 rounded-xl" />
          <Shimmer className="h-14 rounded-xl" />
          <Shimmer className="hidden h-14 rounded-xl sm:block" />
        </div>
        <Shimmer className="h-4 w-32" />
        <Shimmer className="h-3 w-full" />
        <Shimmer className="h-3 w-4/5" />
      </div>
    </LoadingSkeleton>
  );
}

function RecruiterEmailLink({ link }) {
  const holdTimer = useRef(null);
  const held = useRef(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => () => clearTimeout(holdTimer.current), []);

  function startHold(event) {
    held.current = false;
    if (event.pointerType !== 'touch') return;
    holdTimer.current = setTimeout(() => {
      held.current = true;
      setShowHint(true);
    }, 350);
  }

  function endHold() {
    clearTimeout(holdTimer.current);
    setShowHint(false);
  }

  return (
    <a {...link} aria-label="Email recruiter directly" className={`${iconAction} group/email relative`}
      onPointerDown={startHold} onPointerUp={endHold} onPointerCancel={endHold}
      onContextMenu={(event) => { if (held.current) event.preventDefault(); }}
      onClick={(event) => {
        if (held.current && event.detail) { event.preventDefault(); return; }
        link.onClick?.(event);
      }}>
      <Mail aria-hidden="true" className="size-4" />
      <span aria-hidden="true" className={`pointer-events-none absolute top-full left-0 z-10 mt-1 w-max rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white group-hover/email:visible group-focus-visible/email:visible ${showHint ? 'visible' : 'invisible'}`}>Email recruiter directly</span>
    </a>
  );
}

export default function PublicJobDetails({ job, onClose, onApply, onPreviewApplication, applicationPreviewButtonRef, alreadyApplied = false, checkingApplication = false, getContactProps, preview = false }) {
  function contact(href) {
    return preview ? {} : getContactProps?.(href) ?? { href };
  }
  return (
    <div className="text-slate-800 [overflow-wrap:anywhere] dark:text-zinc-100">
      <header className="space-y-4 rounded-t-2xl border-b border-slate-200 bg-theme-accent-soft/70 p-4 sm:p-5 dark:border-zinc-800 dark:bg-theme-primary/15">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-2">
            {job.type && <span className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-theme-primary dark:bg-zinc-900 dark:text-theme-dark-accent">
              <Briefcase aria-hidden="true" className="size-3.5" />{job.type}
            </span>}
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl dark:text-zinc-100">{job.title || 'Job title'}</h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-zinc-400">
              {job.company && <span className="font-semibold">{job.company}</span>}
              {job.location && <span className="inline-flex items-center gap-1.5"><MapPin aria-hidden="true" className="size-4 shrink-0" />{job.location}</span>}
            </div>
          </div>
          {onClose && <button type="button" onClick={onClose} className={iconAction} aria-label="Close job details" title="Close job details">
            <X aria-hidden="true" className="size-5" />
          </button>}
        </div>
        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          {checkingApplication ? <LoadingSkeleton label="Checking application status" className={applicationActions}>
            <Shimmer className={applyButtonSize} />
            <Shimmer className="size-11 shrink-0 rounded-xl" />
          </LoadingSkeleton> : (onApply || preview) && (
            <div className={applicationActions}>
              <button type="button" onClick={onApply} disabled={preview || alreadyApplied}
                className={`${applyButtonSize} inline-flex items-center justify-center gap-2 border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary ${alreadyApplied ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : 'border-transparent bg-theme-primary text-theme-on-primary enabled:cursor-pointer enabled:hover:bg-theme-primary-hover enabled:hover:text-theme-on-primary-hover'}`}>
                {alreadyApplied ? <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" /> : <Send aria-hidden="true" className="size-4 shrink-0" />}
                {alreadyApplied ? 'Already Applied' : 'Apply for this Job'}
              </button>
              {alreadyApplied && onPreviewApplication && <button ref={applicationPreviewButtonRef} type="button" onClick={onPreviewApplication}
                aria-haspopup="dialog" aria-label="Preview your application" title="Preview your application" className={`${iconAction} cursor-pointer`}>
                <Eye aria-hidden="true" className="size-4" />
              </button>}
            </div>
          )}
          {job.email && <RecruiterEmailLink key={job.id} link={contact(jobApplicationMailto(job, `Application for ${job.title} position on NinetyPTE`))} />}
          {job.phone && <a {...contact(`tel:${job.phone}`)} aria-label={`Call recruiter at ${job.phone}`} className={`${contactAction} max-w-full gap-2 px-3 text-sm font-semibold`}>
            <Phone aria-hidden="true" className="size-4 shrink-0" /><span>{job.phone}</span>
          </a>}
        </div>
        <JobSocialLinks job={job} preview={preview} getContactProps={getContactProps} />
      </header>

      <div className="space-y-5 p-4 sm:p-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ['Compensation', job.salary || 'Not specified'],
            ['Experience', job.experience || 'Not specified'],
            ['Posted', formatJobPosted(job.postedDaysAgo)],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-zinc-900">
              <dt className="text-xs text-slate-600 dark:text-zinc-400">{label}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-zinc-100">{value}</dd>
            </div>
          ))}
        </dl>

        {job.description && <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Role Overview</h3>
          <p className="text-sm leading-relaxed whitespace-pre-line text-slate-600 dark:text-zinc-400">{job.description}</p>
        </div>}

        {[
          ['Key Responsibilities', job.responsibilities, 'text-[#007e85]'],
          ['Candidate Requirements', job.requirements, 'text-emerald-500'],
        ].filter(([, items]) => items?.length).map(([label, items, iconColor]) => (
          <div key={label} className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{label}</h3>
            <ul className="space-y-1.5 text-sm text-slate-600 dark:text-zinc-400">
              {items.map((item, index) => (
                <li key={index} className="flex items-start gap-2">
                  <CheckCircle2 aria-hidden="true" className={`mt-0.5 size-3.5 shrink-0 ${iconColor}`} /><span className="min-w-0">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
