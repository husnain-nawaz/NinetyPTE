export const fieldClass = 'mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-medium text-slate-900 focus-visible:border-theme-primary focus-visible:outline-2 focus-visible:outline-theme-primary/40 disabled:opacity-65 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';
export const labelClass = 'block text-sm font-semibold';

export const recordPrimaryButton = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-theme-primary px-4 py-2 text-sm font-bold text-theme-on-primary shadow-sm transition-colors hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';
export const recordIconButton = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white';
export const recordDrawerClass = 'apexpanel-record-drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[35rem] overflow-hidden border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-[2px] sm:border-l sm:border-slate-200 dark:bg-[#14171c] dark:text-zinc-100 dark:sm:border-zinc-800';

export const recordNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function formatRecordDate(value) {
  const parsed = value ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime()) ? date.format(parsed) : '—';
}
