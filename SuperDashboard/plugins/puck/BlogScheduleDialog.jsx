import { useEffect, useId, useRef, useState } from 'react';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';

export default function BlogScheduleDialog({ publishAt, busy, error, onClose, onSchedule }) {
  const dialogRef = useRef(null);
  const headingId = useId();
  const [value, setValue] = useState(() => toDatetimeLocalValue(publishAt));
  const [dateError, setDateError] = useState('');
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function submit(event) {
    event.preventDefault();
    const date = new Date(value);
    if (!(date.getTime() > Date.now()) || toDatetimeLocalValue(date.toISOString()) !== value) {
      setDateError('Choose a valid date and time in the future.');
      return;
    }
    setDateError('');
    onSchedule(date.toISOString());
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <form onSubmit={submit} className="space-y-4">
        <h2 id={headingId} className="text-base font-bold">Schedule publication</h2>
        <label className="block space-y-1.5 text-sm font-semibold">
          <span>Publish date and time</span>
          <input
            type="datetime-local"
            value={value}
            required
            disabled={busy}
            onChange={(event) => { setValue(event.target.value); setDateError(''); }}
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
          />
        </label>
        <p className="text-xs text-slate-600 dark:text-zinc-400">Time zone {timeZone}. The post goes live automatically at this time.</p>
        {(dateError || error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{dateError || error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800">Cancel</button>
          <button type="submit" disabled={busy} className="cursor-pointer rounded-lg bg-cyan-700 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-60">
            {busy ? 'Scheduling…' : 'Schedule post'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
