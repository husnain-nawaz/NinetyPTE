import { ChevronRight } from 'lucide-react';
import JobSocialLinks from './JobSocialLinks';
import { formatJobPosted } from './pteJobs.js';

export default function JobListingCard({ job, selected, detailsId, onSelect, getContactProps, trailingAction }) {
  const color = selected
    ? 'border-theme-primary bg-theme-accent-soft ring-1 ring-theme-primary/20 dark:border-theme-dark-accent dark:bg-theme-primary/15 dark:ring-theme-dark-accent/20'
    : 'border-slate-200 bg-white hover:border-theme-primary/50 dark:border-zinc-800 dark:bg-[#14171c]';

  return (
    <li className={`relative min-w-0 rounded-2xl border transition-colors ${color}`}>
      <button type="button" aria-pressed={selected} aria-controls={detailsId} onClick={onSelect}
        className={`group flex w-full cursor-pointer items-start gap-3 rounded-2xl p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary ${trailingAction ? 'pr-14 sm:pr-12' : ''}`}>
        <span className="min-w-0 flex-1 space-y-2">
          <span className="block break-words text-sm font-bold leading-snug">{job.title}</span>
          <span className="block break-words text-xs text-slate-600 dark:text-zinc-400">{job.company} · {job.location}</span>
          <span className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{job.description}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="rounded-md bg-slate-100 px-2 py-1 font-semibold dark:bg-zinc-800">{job.type}</span>
            <span className="text-slate-600 dark:text-zinc-400">{formatJobPosted(job.postedDaysAgo)}</span>
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-600 group-aria-pressed:text-theme-primary dark:text-zinc-400 dark:group-aria-pressed:text-theme-dark-accent" />
      </button>
      {trailingAction}
      <div className="px-4 pb-4 empty:hidden"><JobSocialLinks job={job} getContactProps={getContactProps} /></div>
    </li>
  );
}
