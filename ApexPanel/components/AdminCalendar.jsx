import { useId, useLayoutEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toDatetimeLocalValue } from '../../frontend/src/promotions/promoPresets';
import { dayKey, parseCalendarDay } from './adminCalendarDates';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_OFFSETS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const MONTH_LABEL = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const ICON_BUTTON = 'grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800';

const afterDays = (day, count) => new Date(day.getTime() + count * 86_400_000);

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

export default function AdminCalendar({ focusedDay, onFocusDay, startDate, endDate = startDate, onSelectDay, maxDate, minDate }) {
  const monthId = useId();
  const dayRef = useRef(null);
  const moveFocus = useRef(false);
  const today = minDate || maxDate || toDatetimeLocalValue(new Date()).slice(0, 10);
  const lastSelectableDay = parseCalendarDay(maxDate);
  const firstSelectableDay = parseCalendarDay(minDate);
  const first = monthStart(focusedDay);
  const nextMonth = monthStart(focusedDay, 1);
  const lastDay = afterDays(nextMonth, -1).getUTCDate();
  const startColumn = first.getUTCDay();
  const weekCount = Math.ceil((startColumn + lastDay) / 7);
  const withinBounds = (day) => lastSelectableDay && day > lastSelectableDay ? lastSelectableDay
    : firstSelectableDay && day < firstSelectableDay ? firstSelectableDay : day;

  useLayoutEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false;
      dayRef.current?.focus();
    }
  }, [focusedDay]);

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
    target = withinBounds(target);
    if (target.getTime() === focusedDay.getTime()) return;
    moveFocus.current = true;
    onFocusDay(target);
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="Previous month" disabled={(first.getUTCFullYear() === 1 && first.getUTCMonth() === 0) || Boolean(firstSelectableDay && first <= monthStart(firstSelectableDay))} onClick={() => onFocusDay(withinBounds(dayInMonth(focusedDay, -1)))} className={ICON_BUTTON}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <p id={monthId} aria-live="polite" className="text-center text-sm font-bold">{MONTH_LABEL.format(focusedDay)}</p>
        <button type="button" aria-label="Next month" disabled={nextMonth.getUTCFullYear() > 9999 || Boolean(maxDate && dayKey(nextMonth) > maxDate)}
          onClick={() => onFocusDay(withinBounds(dayInMonth(focusedDay, 1)))} className={ICON_BUTTON}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div role="grid" aria-labelledby={monthId} aria-multiselectable={startDate !== endDate || undefined} className="mt-1 space-y-0.5">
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
              const edge = key === startDate || key === endDate;
              const inRange = key > startDate && key < endDate;
              return (
                <div key={number} role="gridcell" aria-selected={edge || inRange}>
                  <button
                    ref={focused ? dayRef : undefined}
                    data-calendar-day={key}
                    type="button"
                    tabIndex={focused ? 0 : -1}
                    disabled={Boolean((maxDate && key > maxDate) || (minDate && key < minDate))}
                    aria-label={DAY_LABEL.format(day)}
                    aria-current={key === today ? 'date' : undefined}
                    onClick={() => { onFocusDay(day); onSelectDay(key); }}
                    onKeyDown={handleDayKey}
                    className={`grid ${minDate ? 'min-h-10' : 'min-h-8'} w-full cursor-pointer place-items-center rounded-lg text-xs font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-40 ${edge
                      ? 'bg-theme-primary text-theme-on-primary'
                      : inRange ? 'bg-theme-accent-soft text-theme-secondary dark:bg-theme-primary/15 dark:text-theme-dark-accent'
                        : 'hover:bg-theme-accent-soft aria-[current=date]:text-theme-secondary dark:hover:bg-zinc-800 dark:aria-[current=date]:text-theme-dark-accent'}`}
                  >
                    {number}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
