import { useId, useRef, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import AdminDateRangePicker from '../AdminDateRangePicker';
import { formatCalendarRange } from '../adminCalendarDates';

export default function PromotionScheduleField({ startsAt, endsAt, onChange }) {
  const labelId = useId();
  const valueId = useId();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const dateFrom = toDatetimeLocalValue(startsAt).slice(0, 10);
  const dateThrough = toDatetimeLocalValue(endsAt).slice(0, 10);
  const summary = formatCalendarRange(dateFrom, dateThrough) || 'Select dates';

  function applyDates(from, through) {
    onChange({
      startsAt: from ? new Date(`${from}T00:00:00.000`).toISOString() : '',
      endsAt: through ? new Date(`${through}T23:59:59.999`).toISOString() : '',
    });
  }

  return (
    <div className="max-w-xl">
      <span id={labelId} className="mb-1 block text-xs font-semibold">Date range</span>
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
      {open && (
        <AdminDateRangePicker
          triggerRef={triggerRef}
          title="Schedule dates"
          dateFrom={dateFrom}
          dateThrough={dateThrough}
          onRangeChange={applyDates}
          onDismiss={() => setOpen(false)}
          emptyLabel="No date limit"
          alignStart
          allowReapply
        />
      )}
    </div>
  );
}
