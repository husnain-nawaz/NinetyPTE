import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { toDatetimeLocalValue } from '../../frontend/src/promotions/promoPresets';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_OFFSETS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const MONTH_LABEL = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const VALUE_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const ICON_BUTTON = 'grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800';
const INPUT_CLASS = 'mt-1 block min-w-0 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:scheme-dark';
const SECONDARY_BUTTON = 'cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-300 dark:hover:bg-zinc-800';

const dayKey = (day) => day.toISOString().slice(0, 10);
const afterDays = (day, count) => new Date(day.getTime() + count * 86_400_000);

function parseDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(day.getTime()) && day.getUTCFullYear() > 0 && dayKey(day) === value ? day : null;
}

function monthStart(day, offset = 0) {
  const firstDay = new Date(day);
  firstDay.setUTCMonth(day.getUTCMonth() + offset, 1);
  return firstDay;
}

function dayInMonth(day, offset) {
  const next = monthStart(day, offset);
  const last = afterDays(monthStart(next, 1), -1).getUTCDate();
  return afterDays(next, Math.min(day.getUTCDate(), last) - 1);
}

function CalendarDialog({ label, value, required, onCancel, onApply }) {
  const headingId = useId();
  const monthId = useId();
  const errorId = useId();
  const dialogRef = useRef(null);
  const dayRef = useRef(null);
  const moveFocus = useRef(false);
  const today = toDatetimeLocalValue(new Date()).slice(0, 10);
  const [date, setDate] = useState(value.slice(0, 10));
  const [time, setTime] = useState(value.slice(11, 16));
  const [focusedDay, setFocusedDay] = useState(() => parseDay(date) || parseDay(today));
  const first = monthStart(focusedDay);
  const nextMonth = monthStart(focusedDay, 1);
  const lastDay = afterDays(nextMonth, -1).getUTCDate();
  const startColumn = first.getUTCDay();
  const weekCount = Math.ceil((startColumn + lastDay) / 7);
  const localValue = `${date}T${time}`;
  const selectedDay = parseDay(date);
  const valid = Boolean(selectedDay && time && toDatetimeLocalValue(new Date(localValue)) === localValue);
  const invalidDate = date.length === 10 && !selectedDay;
  const invalidTime = Boolean(selectedDay && time && !valid);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    dayRef.current?.focus();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false;
      dayRef.current?.focus();
    }
  }, [focusedDay]);

  function finish(callback) {
    dialogRef.current.close();
    callback();
  }

  function handleDayKey(event) {
    let target;
    if (event.key in DAY_OFFSETS) target = afterDays(focusedDay, DAY_OFFSETS[event.key]);
    else if (event.key === 'Home') target = afterDays(focusedDay, -focusedDay.getUTCDay());
    else if (event.key === 'End') target = afterDays(focusedDay, 6 - focusedDay.getUTCDay());
    else if (event.key === 'PageUp') target = dayInMonth(focusedDay, event.shiftKey ? -12 : -1);
    else if (event.key === 'PageDown') target = dayInMonth(focusedDay, event.shiftKey ? 12 : 1);
    else return;
    event.preventDefault();
    if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999) return;
    moveFocus.current = true;
    setFocusedDay(target);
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
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label="Previous month" disabled={first.getUTCFullYear() === 1 && first.getUTCMonth() === 0} onClick={() => setFocusedDay(dayInMonth(focusedDay, -1))} className={ICON_BUTTON}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <p id={monthId} aria-live="polite" className="text-center text-sm font-bold">{MONTH_LABEL.format(focusedDay)}</p>
          <button type="button" aria-label="Next month" disabled={nextMonth.getUTCFullYear() > 9999} onClick={() => setFocusedDay(dayInMonth(focusedDay, 1))} className={ICON_BUTTON}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div role="grid" aria-labelledby={monthId} className="mt-1 space-y-0.5">
          <div role="row" className="grid grid-cols-7 text-center text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
            {WEEKDAYS.map((day) => <span key={day} role="columnheader" className="py-1">{day}</span>)}
          </div>
          {Array.from({ length: weekCount }, (_, week) => (
            <div key={week} role="row" className="grid grid-cols-7 gap-0.5">
              {WEEKDAYS.map((_, column) => {
                const number = week * 7 + column - startColumn + 1;
                if (number < 1 || number > lastDay) return <span key={number} role="gridcell" />;
                const day = afterDays(first, number - 1);
                const key = dayKey(day);
                const focused = number === focusedDay.getUTCDate();
                const selected = key === date;
                return (
                  <div key={number} role="gridcell" aria-selected={selected}>
                    <button
                      ref={focused ? dayRef : undefined}
                      type="button"
                      tabIndex={focused ? 0 : -1}
                      aria-label={DAY_LABEL.format(day)}
                      aria-current={key === today ? 'date' : undefined}
                      onClick={() => { setDate(key); setFocusedDay(day); }}
                      onKeyDown={handleDayKey}
                      className={`grid min-h-8 w-full cursor-pointer place-items-center rounded-lg text-xs font-semibold focus-visible:outline-2 focus-visible:outline-cyan-600 ${selected
                        ? 'bg-cyan-700 text-white dark:bg-cyan-400 dark:text-zinc-950'
                        : 'hover:bg-cyan-100 aria-[current=date]:text-cyan-800 dark:hover:bg-zinc-800 dark:aria-[current=date]:text-cyan-300'}`}
                    >
                      {number}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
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
              const day = parseDay(next);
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
