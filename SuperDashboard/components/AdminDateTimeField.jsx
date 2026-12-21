import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { toDatetimeLocalValue } from '../../frontend/src/promotions/promoPresets';
import AdminCalendar from './AdminCalendar';
import { parseCalendarDay } from './adminCalendarDates';

const VALUE_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const INPUT_CLASS = 'mt-1 block min-w-0 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:scheme-dark';
const SECONDARY_BUTTON = 'cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-300 dark:hover:bg-zinc-800';

function CalendarDialog({ label, value, required, onCancel, onApply }) {
  const headingId = useId();
  const errorId = useId();
  const dialogRef = useRef(null);
  const today = toDatetimeLocalValue(new Date()).slice(0, 10);
  const [date, setDate] = useState(value.slice(0, 10));
  const [time, setTime] = useState(value.slice(11, 16));
  const [focusedDay, setFocusedDay] = useState(() => parseCalendarDay(date) || parseCalendarDay(today));
  const localValue = `${date}T${time}`;
  const selectedDay = parseCalendarDay(date);
  const valid = Boolean(selectedDay && time && toDatetimeLocalValue(new Date(localValue)) === localValue);
  const invalidDate = date.length === 10 && !selectedDay;
  const invalidTime = Boolean(selectedDay && time && !valid);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    dialog.querySelector('[data-calendar-day][tabindex="0"]')?.focus();
    return () => dialog.close();
  }, []);

  function finish(callback) {
    dialogRef.current.close();
    callback();
  }

  function apply() {
    if (valid) finish(() => onApply(localValue));
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        finish(onCancel);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          finish(onCancel);
          return;
        }
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          apply();
        }
      }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-sm overflow-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 sm:p-5"
    >
      <h2 id={headingId} className="flex items-center gap-2 text-sm font-bold">
        <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
        {label}
      </h2>
      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2 dark:border-zinc-800 dark:bg-zinc-950/40">
        <AdminCalendar focusedDay={focusedDay} onFocusDay={setFocusedDay} startDate={date} onSelectDay={setDate} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="min-w-0 text-xs font-semibold">
          Date
          <input
            type="text"
            value={date}
            placeholder="YYYY-MM-DD"
            maxLength={10}
            aria-invalid={invalidDate || undefined}
            aria-describedby={invalidDate ? errorId : undefined}
            className={INPUT_CLASS}
            onChange={(event) => {
              const next = event.target.value;
              setDate(next);
              const day = parseCalendarDay(next);
              if (day) setFocusedDay(day);
            }}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Time
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={invalidTime || undefined}
            aria-describedby={invalidTime ? errorId : undefined}
            className={INPUT_CLASS}
          />
        </label>
      </div>
      {(invalidDate || invalidTime) && (
        <p id={errorId} className="mt-2 text-xs text-rose-700 dark:text-rose-300">
          {invalidDate ? 'Enter a valid date in YYYY-MM-DD format.' : 'Choose a time that exists on this date in your time zone.'}
        </p>
      )}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {value && !required && <button type="button" onClick={() => finish(() => onApply(''))} className={`mr-auto ${SECONDARY_BUTTON}`}>Clear</button>}
        <button type="button" onClick={() => finish(onCancel)} className={SECONDARY_BUTTON}>Cancel</button>
        <button type="button" disabled={!valid} onClick={apply} className="cursor-pointer rounded-lg bg-cyan-700 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-50">Apply</button>
      </div>
    </dialog>
  );
}

export default function AdminDateTimeField({ label, value, onChange, required, disabled, className = '', hideLabel = false }) {
  const labelId = useId();
  const valueId = useId();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const selected = new Date(value);

  function dismiss() {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  return (
    <div className={`min-w-0 ${className}`}>
      <span id={labelId} className={hideLabel ? 'sr-only' : 'mb-1 block text-xs font-semibold'}>{label}</span>
      <button
        ref={triggerRef}
        type="button"
        aria-labelledby={labelId}
        aria-describedby={valueId}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-left text-xs text-slate-700 hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
      >
        <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
        <span id={valueId} className="flex-1 font-medium">{Number.isFinite(selected.getTime()) ? VALUE_LABEL.format(selected) : 'Select date and time'}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
      </button>
      {open && (
        <CalendarDialog
          label={label}
          value={value}
          required={required}
          onCancel={dismiss}
          onApply={(nextValue) => {
            onChange(nextValue);
            dismiss();
          }}
        />
      )}
    </div>
  );
}
