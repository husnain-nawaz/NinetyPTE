import { CONTACT_STATUSES } from '../../../backend/shared/contactMessages.js';

const statusStyles = {
  new: 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200',
  in_progress: 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200',
  replied: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-200',
  resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
};

const inboxDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const detailDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function formatInboxDate(value, includeTime = false) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? (includeTime ? detailDate : inboxDate).format(date) : '—';
}

export function ContactStatus({ status }) {
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[status] ?? ''}`}>
    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />{CONTACT_STATUSES[status]}
  </span>;
}

export const inboxButton = 'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800';
