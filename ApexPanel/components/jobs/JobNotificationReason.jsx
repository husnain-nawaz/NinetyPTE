import { JOB_RECRUITMENT_COMMENT_LIMIT } from '../../../backend/shared/jobListings.js';

export default function JobNotificationReason({ value, onChange, disabled = false }) {
  return (
    <label className="block space-y-1 text-xs font-semibold">
      <span>Reason for this change (optional)</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} rows={3}
        maxLength={JOB_RECRUITMENT_COMMENT_LIMIT}
        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-normal focus-visible:outline-2 focus-visible:outline-theme-primary disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900" />
      <span className="block font-normal text-slate-600 dark:text-zinc-400">Students will see this note in their dashboard notification.</span>
    </label>
  );
}
