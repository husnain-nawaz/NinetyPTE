import { useId, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, X } from 'lucide-react';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import AdminCalendar, { parseCalendarDay } from '../AdminCalendar';
import AdminCalendarPopover from '../AdminCalendarPopover';

const DATE_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const TIMESTAMP_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const ENDPOINTS = [
  { field: 'startsAt', label: 'Start' },
  { field: 'endsAt', label: 'End' },
];

function localParts(timestamp) {
  const [date = '', time = ''] = toDatetimeLocalValue(timestamp).split('T');
  return { date, time };
}

function scheduleTimestamp({ date, time }, original) {
  if (!date) return '';
  if (!time) return null;
  const local = `${date}T${time}`;
  if (local === toDatetimeLocalValue(original)) return original;
  const timestamp = new Date(local);
  return toDatetimeLocalValue(timestamp) === local ? timestamp.toISOString() : null;
}

function ScheduleCalendar({ startsAt, endsAt, triggerRef, onChange, onDismiss }) {
  const statusId = useId();
  const dateButtons = useRef({});
  const [draft, setDraft] = useState(() => ({ startsAt: localParts(startsAt), endsAt: localParts(endsAt) }));
  const [active, setActive] = useState(() => draft.startsAt.date && !draft.endsAt.date ? 'endsAt' : 'startsAt');
  const [focusedDay, setFocusedDay] = useState(() => (
    parseCalendarDay(draft.startsAt.date || draft.endsAt.date)
    || parseCalendarDay(toDatetimeLocalValue(new Date()).slice(0, 10))
  ));
  const start = scheduleTimestamp(draft.startsAt, startsAt);
  const end = scheduleTimestamp(draft.endsAt, endsAt);
  const invalidRange = Boolean(start && end && Date.parse(end) <= Date.parse(start));
  const invalidTime = (start === null && Boolean(draft.startsAt.time)) || (end === null && Boolean(draft.endsAt.time));
  const canApply = start !== null && end !== null && !invalidRange && (start !== startsAt || end !== endsAt);
  let status = 'Times use your device’s time zone.';
  if (invalidRange) status = 'The end time must be after the start time.';
  else if (invalidTime) status = 'Choose a time that exists on this date in your time zone.';
  else if (start === null || end === null) status = 'Set a time for each selected date.';
  else if (!draft[active].date) status = active === 'startsAt' ? 'Choose a start date.' : 'Choose an end date.';

  function updateEndpoint(field, patch) {
    setDraft((previous) => ({ ...previous, [field]: { ...previous[field], ...patch } }));
  }

  function selectDay(date) {
    updateEndpoint(active, { date });
    if (active === 'startsAt' && !draft.endsAt.date) setActive('endsAt');
  }

  return (
    <AdminCalendarPopover triggerRef={triggerRef} title="Schedule dates" alignStart onDismiss={onDismiss}>
      <div className="grid grid-cols-2 gap-2 px-3 pt-3">
        {ENDPOINTS.map(({ field, label }) => {
          const { date, time } = draft[field];
          const day = parseCalendarDay(date);
          const timeInvalid = Boolean(time && (field === 'startsAt' ? start : end) === null)
            || (field === 'endsAt' && invalidRange);
          return (
            <div key={field} className="min-w-0">
              <div className="relative">
                <button
                  ref={(button) => { dateButtons.current[field] = button; }}
                  type="button"
                  aria-pressed={active === field}
                  onClick={() => {
                    setActive(field);
                    if (day) setFocusedDay(day);
                  }}
                  className="block w-full cursor-pointer rounded-lg border border-slate-200 px-2 py-1.5 pr-7 text-left hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 aria-pressed:border-cyan-500 aria-pressed:bg-cyan-50 dark:border-zinc-700 dark:aria-pressed:border-cyan-500 dark:aria-pressed:bg-cyan-950/50"
                >
                  <span className="block text-[10px] font-semibold text-slate-600 dark:text-zinc-300">{label} date</span>
                  <span className="block text-xs font-semibold">{day ? DATE_LABEL.format(day) : 'Select date'}</span>
                </button>
                {day && (
                  <button
                    type="button"
                    aria-label={`Clear ${label.toLowerCase()} date and time`}
                    onClick={() => {
                      updateEndpoint(field, { date: '', time: '' });
                      setActive(field);
                      dateButtons.current[field]?.focus();
                    }}
                    className="absolute right-1 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                )}
              </div>
              <label className="mt-2 block text-[10px] font-semibold text-slate-600 dark:text-zinc-300">
                {label} time
                <input
                  type="time"
                  value={time}
                  disabled={!day}
                  aria-invalid={timeInvalid || undefined}
                  aria-describedby={timeInvalid ? statusId : undefined}
                  onChange={(event) => updateEndpoint(field, { time: event.target.value })}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
                  className="mt-0.5 block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:scheme-dark"
                />
              </label>
            </div>
          );
        })}
      </div>
      <div className="min-h-[17.5rem] px-3 py-2">
        <AdminCalendar
          focusedDay={focusedDay}
          onFocusDay={setFocusedDay}
          startDate={draft.startsAt.date || draft.endsAt.date}
          endDate={draft.endsAt.date || draft.startsAt.date}
          onSelectDay={selectDay}
        />
      </div>
      <div className="flex min-h-11 items-center justify-between gap-2 border-t border-slate-100 px-4 py-1.5 text-xs dark:border-zinc-800">
        <p id={statusId} role="status" className={invalidRange || invalidTime ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-zinc-300'}>{status}</p>
        <button
          type="button"
          disabled={!canApply}
          onClick={() => {
            onChange({ startsAt: start, endsAt: end });
            onDismiss();
          }}
          className="shrink-0 cursor-pointer rounded-md bg-cyan-700 px-2.5 py-1.5 font-semibold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-45 dark:bg-cyan-400 dark:text-zinc-950 dark:hover:bg-cyan-300"
        >
          Apply
        </button>
      </div>
    </AdminCalendarPopover>
  );
}

export default function PromotionScheduleField({ startsAt = '', endsAt = '', onChange }) {
  const labelId = useId();
  const valueId = useId();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const start = new Date(startsAt || NaN);
  const end = new Date(endsAt || NaN);
  const hasStart = Number.isFinite(start.getTime());
  const hasEnd = Number.isFinite(end.getTime());
  let summary = 'Select start and end dates';
  if (hasStart && hasEnd) summary = `${TIMESTAMP_LABEL.format(start)} – ${TIMESTAMP_LABEL.format(end)}`;
  else if (hasStart) summary = `Starts ${TIMESTAMP_LABEL.format(start)}`;
  else if (hasEnd) summary = `Ends ${TIMESTAMP_LABEL.format(end)}`;

  return (
    <div className="max-w-xl">
      <span id={labelId} className="mb-1 block text-xs font-semibold">Date and time range</span>
      <button
        ref={triggerRef}
        type="button"
        aria-labelledby={labelId}
        aria-describedby={valueId}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-left text-xs text-slate-700 hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
      >
        <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
        <span id={valueId} className="flex-1 font-medium">{summary}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
      </button>
      {open && <ScheduleCalendar startsAt={startsAt} endsAt={endsAt} triggerRef={triggerRef} onChange={onChange} onDismiss={() => setOpen(false)} />}
    </div>
  );
}
