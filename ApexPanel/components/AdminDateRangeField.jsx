import { useId, useRef, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import AdminDateRangePicker from './AdminDateRangePicker';
import { formatCalendarRange } from './adminCalendarDates';

const dateField = 'min-h-9 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs font-medium text-slate-700 hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200';

export default function AdminDateRangeField({
  title, label = 'Date range', dateFrom, dateThrough, onRangeChange, emptyLabel, allowReapply, allowOpenEnds,
  triggerClassName = dateField,
}) {
  const labelId = useId();
  const valueId = useId();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const summary = formatCalendarRange(dateFrom, dateThrough) || emptyLabel || 'Select dates';

  return (
    <div className="min-w-0">
      <span id={labelId} className="mb-1 block text-xs font-semibold">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        aria-labelledby={labelId}
        aria-describedby={valueId}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`flex w-full cursor-pointer items-center gap-2 text-left ${triggerClassName}`}
      >
        <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
        <span id={valueId} className="min-w-0 flex-1" title={summary}>{summary}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
      </button>
      {open && (
        <AdminDateRangePicker
          triggerRef={triggerRef}
          title={title}
          dateFrom={dateFrom}
          dateThrough={dateThrough}
          onRangeChange={onRangeChange}
          onDismiss={() => setOpen(false)}
          emptyLabel={emptyLabel}
          alignStart
          allowReapply={allowReapply}
          allowOpenEnds={allowOpenEnds}
        />
      )}
    </div>
  );
}
