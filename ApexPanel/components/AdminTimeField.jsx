import { useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Clock, X } from 'lucide-react';
import { toDatetimeLocalValue } from '../../frontend/src/promotions/promoPresets';
import useAnchoredDialog from '../../frontend/src/hooks/useAnchoredDialog';

const twoDigits = (value) => String(value).padStart(2, '0');
const hours = Array.from({ length: 12 }, (_, index) => twoDigits(index + 1));
const minutes = Array.from({ length: 60 }, (_, index) => twoDigits(index));
const periods = ['AM', 'PM'];

function readTime(value) {
  const [hour, minute] = value.split(':');
  return { hour: twoDigits(Number(hour) % 12 || 12), minute, period: Number(hour) < 12 ? 'AM' : 'PM' };
}

const formatTime = ({ hour, minute, period }) => `${hour}:${minute} ${period}`;

function TimeOptions({ name, label, options, value, onChange }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 w-full text-center text-xs font-semibold text-[var(--admin-picker-muted)]">{label}</legend>
      <div data-time-options className="relative max-h-46 space-y-0.5 overflow-y-auto overscroll-contain rounded-xl bg-[var(--admin-picker-hover)] p-1 [scrollbar-width:thin]">
        {options.map((option) => (
          <label key={option} className="relative grid min-h-11 place-items-center rounded-lg text-sm font-semibold tabular-nums hover:bg-[var(--admin-picker-surface)] has-checked:bg-[var(--admin-picker-selection)] has-checked:text-[var(--admin-picker-selected-text)] has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-[var(--admin-picker-ring)]">
            <input type="radio" name={name} value={option} checked={option === value} onChange={() => onChange(option)}
              className="absolute inset-0 size-full cursor-pointer opacity-0" />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TimeDialog({ triggerRef, id, label, value, onDismiss, onApply }) {
  const headingId = useId();
  const dialogRef = useRef(null);
  const [time, setTime] = useState(() => readTime(value || toDatetimeLocalValue(new Date()).slice(11, 16)));
  useAnchoredDialog(dialogRef, triggerRef, { alignStart: true, focusSelector: 'input:checked' });

  useLayoutEffect(() => {
    for (const list of dialogRef.current.querySelectorAll('[data-time-options]')) {
      const option = list.querySelector('input:checked').parentElement;
      list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2;
    }
  }, []);

  function dismiss() {
    dialogRef.current.close();
    onDismiss();
  }

  function cancel(event) {
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  }

  function apply() {
    const hour = Number(time.hour) % 12 + (time.period === 'PM' ? 12 : 0);
    onApply(`${twoDigits(hour)}:${time.minute}`);
    dismiss();
  }

  return (
    <dialog ref={dialogRef} id={id} aria-labelledby={headingId} onCancel={cancel}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') cancel(event);
        if (event.key === 'Enter') {
          event.stopPropagation();
          if (event.target instanceof HTMLInputElement) {
            event.preventDefault();
            apply();
          }
        }
      }}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-1.5rem)] w-[min(18rem,calc(100vw-1.5rem))] max-w-none overflow-auto overscroll-contain rounded-2xl border border-[var(--admin-picker-border)] bg-[var(--admin-picker-surface)] p-0 text-[var(--admin-picker-text)] shadow-[var(--admin-picker-shadow)] backdrop:bg-slate-950/20"
    >
      <div className="space-y-3 p-3">
        <header className="flex min-h-11 items-center gap-2 border-b border-[var(--admin-picker-border)] pb-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--admin-picker-selection)] text-[var(--admin-picker-selected-text)]">
            <Clock aria-hidden="true" className="size-4" />
          </span>
          <h2 id={headingId} className="min-w-0 flex-1 text-sm font-bold">{label}</h2>
          <button type="button" aria-label="Close time picker" onClick={dismiss}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--admin-picker-muted)] hover:bg-[var(--admin-picker-hover)] focus-visible:outline-2 focus-visible:outline-[var(--admin-picker-ring)]">
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <div className="grid grid-cols-3 gap-2">
          <TimeOptions name={`${headingId}-hour`} label="Hour" options={hours} value={time.hour} onChange={(hour) => setTime({ ...time, hour })} />
          <TimeOptions name={`${headingId}-minute`} label="Minute" options={minutes} value={time.minute} onChange={(minute) => setTime({ ...time, minute })} />
          <TimeOptions name={`${headingId}-period`} label="AM / PM" options={periods} value={time.period} onChange={(period) => setTime({ ...time, period })} />
        </div>
        <footer className="flex items-center justify-between gap-2 border-t border-[var(--admin-picker-border)] pt-2">
          <output className="px-1 text-sm font-bold tabular-nums">{formatTime(time)}</output>
          <button type="button" onClick={apply} className="min-h-11 cursor-pointer rounded-xl bg-theme-primary px-3 text-xs font-bold text-theme-on-primary hover:bg-theme-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--admin-picker-ring)]">Set time</button>
        </footer>
      </div>
    </dialog>
  );
}

export default function AdminTimeField({ label, value, onChange, invalid, describedBy }) {
  const labelId = useId();
  const valueId = useId();
  const dialogId = useId();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);

  return (
    <div className="min-w-0">
      <span id={labelId} className="mb-1 block text-xs font-semibold">{label}</span>
      <button ref={triggerRef} type="button" aria-labelledby={labelId} aria-describedby={describedBy ? `${valueId} ${describedBy}` : valueId}
        aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? dialogId : undefined} aria-invalid={invalid || undefined}
        onClick={() => setOpen(true)}
        className="flex min-h-11 w-full cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-picker-border)] bg-[var(--admin-picker-surface)] px-2.5 py-2 text-left text-xs text-[var(--admin-picker-text)] hover:border-[var(--admin-picker-ring)] focus-visible:outline-2 focus-visible:outline-[var(--admin-picker-ring)] aria-[invalid=true]:border-rose-500 disabled:cursor-default disabled:opacity-60"
      >
        <Clock aria-hidden="true" className="size-4 shrink-0 text-[var(--admin-picker-ring)]" />
        <span id={valueId} className="min-w-0 flex-1 font-medium tabular-nums">{value ? formatTime(readTime(value)) : 'Select time'}</span>
        <ChevronDown aria-hidden="true" className="size-3 shrink-0 text-[var(--admin-picker-muted)]" />
      </button>
      {open && <TimeDialog triggerRef={triggerRef} id={dialogId} label={label} value={value} onApply={onChange} onDismiss={() => setOpen(false)} />}
    </div>
  );
}
