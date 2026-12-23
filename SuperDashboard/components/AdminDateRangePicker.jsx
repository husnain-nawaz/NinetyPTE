import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { toDatetimeLocalValue } from '../../frontend/src/promotions/promoPresets';
import AdminCalendar from './AdminCalendar';
import { formatCalendarRange, parseCalendarDay } from './adminCalendarDates';

export default function AdminDateRangePicker({
  triggerRef, title, dateFrom, dateThrough, onRangeChange, onDismiss,
  alignStart = false, emptyLabel = 'All dates', allowReapply = false,
}) {
  const dialogRef = useRef(null);
  const headingId = useId();
  const [selection, setSelection] = useState(null);
  const [focusedDay, setFocusedDay] = useState(() => (
    parseCalendarDay(dateFrom || dateThrough) || parseCalendarDay(toDatetimeLocalValue(new Date()).slice(0, 10))
  ));
  const from = selection ? selection.from : dateFrom;
  const through = selection ? selection.through || from : dateThrough;
  const awaitingEnd = Boolean(selection?.from && !selection.through);
  const changed = selection !== null && (from !== dateFrom || through !== dateThrough || (allowReapply && Boolean(from)));
  const rangeLabel = formatCalendarRange(from, through);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    function position() {
      const anchor = trigger.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      const anchorLeft = alignStart ? anchor.left : anchor.right - dialog.offsetWidth;
      const left = Math.min(anchorLeft, window.innerWidth - dialog.offsetWidth - margin);
      const below = anchor.bottom + gap;
      const above = anchor.top - gap - dialog.offsetHeight;
      const bottomLimit = window.innerHeight - dialog.offsetHeight - margin;
      dialog.style.left = `${Math.max(margin, left)}px`;
      dialog.style.top = `${Math.max(margin, Math.min(bottomLimit, below <= bottomLimit ? below : above))}px`;
    }

    dialog.showModal();
    position();
    dialog.querySelector('[data-calendar-day][tabindex="0"]')?.focus({ preventScroll: true });
    window.addEventListener('resize', position);
    const observer = new ResizeObserver(position);
    observer.observe(dialog);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      dialog.close();
      trigger.focus({ preventScroll: true });
    };
  }, [alignStart, triggerRef]);

  function dismiss() {
    if (!dialogRef.current?.open) return;
    dialogRef.current.close();
    onDismiss();
  }

  function cancel(event) {
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  }

  function selectDay(day) {
    setSelection((previous) => {
      if (!previous?.from || previous.through) return { from: day, through: '' };
      const [start, end] = [previous.from, day].sort();
      return { from: start, through: end };
    });
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={cancel}
      onKeyDown={(event) => { if (event.key === 'Escape') cancel(event); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-1.5rem)] w-[min(20rem,calc(100vw-1.5rem))] max-w-none overflow-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 dark:border-zinc-800">
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays aria-hidden="true" className="size-4 text-cyan-700 dark:text-cyan-300" />
          {title}
        </h2>
        <button type="button" aria-label="Close calendar" onClick={dismiss} className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-400 dark:hover:bg-zinc-800">
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div className="min-h-[17.5rem] px-3 py-2">
        <AdminCalendar
          focusedDay={focusedDay}
          onFocusDay={setFocusedDay}
          startDate={from || through}
          endDate={through || from}
          onSelectDay={selectDay}
        />
      </div>
      <div className="flex min-h-11 items-center justify-between gap-2 border-t border-slate-100 px-4 py-1.5 text-xs dark:border-zinc-800">
        <p role="status" className="min-w-0 text-slate-600 dark:text-zinc-300">
          {awaitingEnd ? 'Choose an end date' : rangeLabel || (changed ? emptyLabel : 'Choose a date or range')}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          {rangeLabel && (
            <button type="button" aria-label="Clear dates" className="cursor-pointer rounded px-1.5 py-1 font-semibold text-cyan-700 hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-cyan-300 dark:hover:bg-cyan-950/50"
              onClick={() => setSelection({ from: '', through: '' })}>
              Clear
            </button>
          )}
          <button type="button" disabled={!changed} onClick={() => { onRangeChange(from, through); dismiss(); }}
            className="cursor-pointer rounded-md bg-cyan-700 px-2.5 py-1.5 font-semibold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-45 dark:bg-cyan-400 dark:text-zinc-950 dark:hover:bg-cyan-300">
            Apply
          </button>
        </div>
      </div>
    </dialog>
  );
}
