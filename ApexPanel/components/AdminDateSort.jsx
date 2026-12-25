import { useEffect, useRef, useState } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react';
import AdminDateRangePicker from './AdminDateRangePicker';
import { formatCalendarRange } from './adminCalendarDates';

const CLICK_INTERVAL = 320;

export default function AdminDateSort({
  dateOrder, dateFrom, dateThrough, onToggleOrder, onRangeChange,
  sortLabel = 'Sort by creation date', calendarTitle = 'Creation dates', className = 'size-9', maxDate, allowOpenEnds,
}) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const triggerRef = useRef(null);
  const clickCount = useRef(0);
  const clickTimer = useRef(null);
  const newest = dateOrder === 'newest';
  const Icon = newest ? ArrowDownWideNarrow : ArrowUpNarrowWide;
  const label = `${sortLabel}, ${newest ? 'newest' : 'oldest'} first`;
  const range = formatCalendarRange(dateFrom, dateThrough);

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
        aria-keyshortcuts="Alt+ArrowDown" title={`${label}. ${range ? `${range}. ` : ''}Click three times for the calendar.`}
        onClick={handleClick} onKeyDown={(event) => {
          if (event.altKey && event.key === 'ArrowDown') {
            event.preventDefault();
            openCalendar();
          }
        }}
        className={`relative grid shrink-0 cursor-pointer touch-manipulation place-items-center rounded-lg border hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 ${className} ${range
          ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200'
          : 'border-slate-200 text-slate-600 dark:border-zinc-700 dark:text-zinc-300'}`}>
        <Icon aria-hidden="true" className="size-4" />
      </button>
      {calendarOpen && (
        <AdminDateRangePicker triggerRef={triggerRef} title={calendarTitle} dateFrom={dateFrom} dateThrough={dateThrough} onRangeChange={onRangeChange}
          onDismiss={() => setCalendarOpen(false)} maxDate={maxDate} allowOpenEnds={allowOpenEnds} />
      )}
    </>
  );
}
