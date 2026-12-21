import { useEffect, useRef, useState } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import AdminCalendar, { parseCalendarDay } from '../AdminCalendar';
import AdminCalendarPopover from '../AdminCalendarPopover';

const CLICK_INTERVAL = 320;
const DATE_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

function QuestionDatePicker({ triggerRef, dateFrom, dateThrough, onRangeChange, onDismiss }) {
  const [draft, setDraft] = useState({ from: dateFrom, through: dateThrough });
  const [focusedDay, setFocusedDay] = useState(() => (
    parseCalendarDay(dateFrom) || parseCalendarDay(toDatetimeLocalValue(new Date()).slice(0, 10))
  ));
  const through = draft.through || draft.from;
  const changed = draft.from !== dateFrom || through !== dateThrough;
  const selection = draft.from
    ? DATE_LABEL.formatRange(parseCalendarDay(draft.from), parseCalendarDay(through)) : '';

  function selectDay(day) {
    setDraft((range) => {
      if (!range.from || range.through) return { from: day, through: '' };
      const [from, through] = [range.from, day].sort();
      return { from, through };
    });
  }

  function applyDates() {
    onRangeChange(draft.from, through);
    onDismiss();
  }

  return (
    <AdminCalendarPopover triggerRef={triggerRef} title="Creation dates" onDismiss={onDismiss}>
      <div className="min-h-[17.5rem] px-3 py-2">
        <AdminCalendar focusedDay={focusedDay} onFocusDay={setFocusedDay} startDate={draft.from} endDate={through} onSelectDay={selectDay} />
      </div>
      <div className="flex min-h-11 items-center justify-between gap-2 border-t border-slate-100 px-4 py-1.5 text-xs dark:border-zinc-800">
        <p role="status" className="min-w-0 text-slate-600 dark:text-zinc-300">
          {draft.from && !draft.through ? 'Choose an end date' : selection || (changed ? 'All dates' : 'Choose a date or range')}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          {selection && (
            <button type="button" aria-label="Clear dates" className="cursor-pointer rounded px-1.5 py-1 font-semibold text-cyan-700 hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-cyan-300 dark:hover:bg-cyan-950/50"
              onClick={() => setDraft({ from: '', through: '' })}>
              Clear
            </button>
          )}
          <button type="button" disabled={!changed} onClick={applyDates}
            className="cursor-pointer rounded-md bg-cyan-700 px-2.5 py-1.5 font-semibold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-45 dark:bg-cyan-400 dark:text-zinc-950 dark:hover:bg-cyan-300">
            Apply
          </button>
        </div>
      </div>
    </AdminCalendarPopover>
  );
}

export default function QuestionDateSort({ dateOrder, dateFrom, dateThrough, onToggleOrder, onRangeChange }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const triggerRef = useRef(null);
  const clickCount = useRef(0);
  const clickTimer = useRef(null);
  const newest = dateOrder === 'newest';
  const Icon = newest ? ArrowDownWideNarrow : ArrowUpNarrowWide;
  const label = `Sort by creation date, ${newest ? 'newest' : 'oldest'} first`;

  useEffect(() => () => window.clearTimeout(clickTimer.current), []);

  function openCalendar() {
    window.clearTimeout(clickTimer.current);
    clickCount.current = 0;
    setCalendarOpen(true);
  }

  function handleClick(event) {
    window.clearTimeout(clickTimer.current);
    if (event.detail === 0) {
      clickCount.current = 0;
      onToggleOrder();
      return;
    }

    clickCount.current += 1;
    if (clickCount.current === 3) {
      openCalendar();
      return;
    }
    clickTimer.current = window.setTimeout(() => {
      clickCount.current = 0;
      onToggleOrder();
    }, CLICK_INTERVAL);
  }

  return (
    <>
      <button ref={triggerRef} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={calendarOpen}
        aria-keyshortcuts="Alt+ArrowDown" title={`${label}. Click three times for the calendar.`}
        onClick={handleClick} onKeyDown={(event) => {
          if (event.altKey && event.key === 'ArrowDown') {
            event.preventDefault();
            openCalendar();
          }
        }}
        className={`relative grid size-9 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-lg border hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 ${dateFrom || dateThrough
          ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200'
          : 'border-slate-200 text-slate-600 dark:border-zinc-700 dark:text-zinc-300'}`}>
        <Icon aria-hidden="true" className="size-4" />
      </button>
      {calendarOpen && (
        <QuestionDatePicker triggerRef={triggerRef} dateFrom={dateFrom} dateThrough={dateThrough} onRangeChange={onRangeChange}
          onDismiss={() => setCalendarOpen(false)} />
      )}
    </>
  );
}
