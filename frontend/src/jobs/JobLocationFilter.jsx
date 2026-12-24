import { useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import useAnchoredDialog from '../hooks/useAnchoredDialog';

const searchThreshold = 8;
const allLocations = 'All locations';

function LocationPicker({ id, triggerRef, locations, value, onSelect, onDismiss }) {
  const headingId = useId();
  const dialogRef = useRef(null);
  const [query, setQuery] = useState('');
  const searchable = locations.size > searchThreshold;
  const search = searchable ? query.trim().toLowerCase() : '';
  const options = [...locations]
    .filter(([key]) => key.includes(search))
    .sort(([, first], [, second]) => first.localeCompare(second));
  if (!search) options.unshift(['', allLocations]);

  useAnchoredDialog(dialogRef, triggerRef, { alignStart: true, focusSelector: 'input, button' });

  return (
    <dialog ref={dialogRef} id={id} aria-labelledby={headingId}
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onDismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onDismiss(); }}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-1.5rem)] w-[min(18rem,calc(100vw-1.5rem))] max-w-none overflow-auto rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="space-y-2 p-2">
        <h2 id={headingId} className="sr-only">Filter jobs by location</h2>
        {searchable && <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-slate-500 dark:text-zinc-400" />
          <input type="search" aria-label="Search locations" placeholder="Search locations" value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-800" />
        </div>}
        <div className="max-h-[min(16rem,45dvh)] overflow-y-auto overscroll-contain">
          {options.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={value === key} onClick={() => onSelect(key)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary aria-pressed:bg-theme-accent-soft aria-pressed:font-semibold aria-pressed:text-theme-primary dark:hover:bg-zinc-800 dark:aria-pressed:bg-theme-primary/15 dark:aria-pressed:text-theme-dark-accent"
            >
              <span className="min-w-0 flex-1 wrap-break-word">{label}</span>
              {value === key && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </button>
          ))}
          {options.length === 0 && <p role="status" className="px-2.5 py-2 text-sm text-slate-600 dark:text-zinc-400">No matching locations.</p>}
        </div>
      </div>
    </dialog>
  );
}

export default function JobLocationFilter({ locations, value, onChange, fieldClassName, hideLabel = false }) {
  const labelId = useId();
  const valueId = useId();
  const dialogId = useId();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);

  return (
    <div className="min-w-0">
      <span id={labelId} className={hideLabel ? 'sr-only' : 'mb-1 block text-xs font-semibold'}>Location</span>
      <button ref={triggerRef} type="button" aria-labelledby={labelId} aria-describedby={valueId}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined}
        disabled={locations.size === 0} onClick={() => setOpen(true)}
        className={`${fieldClassName} flex cursor-pointer items-center gap-2 text-left disabled:cursor-default`}>
        <span id={valueId} className="min-w-0 flex-1 truncate">{locations.get(value) || allLocations}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
      </button>
      {open && <LocationPicker id={dialogId} triggerRef={triggerRef} locations={locations} value={value}
        onSelect={(location) => { onChange(location); setOpen(false); }} onDismiss={() => setOpen(false)} />}
    </div>
  );
}
