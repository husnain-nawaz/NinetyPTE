import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import useAnchoredDialog from '../../hooks/useAnchoredDialog';
import { LoadingSkeleton, Shimmer } from './LoadingSkeleton';

function FilterOptions({ id, title, triggerRef, options, value, onSelect, onDismiss, searchLabel, emptyMessage, loadOptions }) {
  const headingId = useId();
  const dialogRef = useRef(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  const search = searchLabel ? query.trim().toLowerCase() : '';
  const requestKey = JSON.stringify([search, page, retry]);
  const current = result?.key === requestKey ? result : null;
  const visibleOptions = loadOptions ? [...options, ...(current?.options ?? [])]
    : search ? options.filter(([key, label]) => key && label.toLowerCase().includes(search)) : options;

  useEffect(() => {
    if (!loadOptions) return;
    const request = new AbortController();
    const timeout = window.setTimeout(() => {
      loadOptions({ search, page, signal: request.signal }).then(({ options, hasMore }) => {
        if (!request.signal.aborted) setResult({ key: requestKey, options, hasMore });
      }).catch((error) => {
        if (!request.signal.aborted) setResult({ key: requestKey, error: error.message || 'Could not load options.' });
      });
    }, search ? 180 : 0);
    return () => { request.abort(); window.clearTimeout(timeout); };
  }, [loadOptions, search, page, requestKey]);

  useAnchoredDialog(dialogRef, triggerRef, { alignStart: true, focusSelector: searchLabel ? 'input' : 'button' });

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onDismiss();
      return;
    }
    const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
    const buttons = [...dialogRef.current.querySelectorAll('button:not([disabled])')];
    if (!buttons.length) return;
    const current = buttons.indexOf(document.activeElement);
    const next = current < 0 ? (direction > 0 ? 0 : buttons.length - 1) : (current + direction + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next].focus();
  }

  return (
    <dialog ref={dialogRef} id={id} aria-labelledby={headingId} onKeyDown={handleKeyDown}
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onDismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onDismiss(); }}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-1.5rem)] w-[min(18rem,calc(100vw-1.5rem))] max-w-none overflow-auto rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="space-y-2 p-2">
        <h2 id={headingId} className="sr-only">{title}</h2>
        {searchLabel && <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-slate-500 dark:text-zinc-400" />
          <input type="search" aria-label={searchLabel} placeholder={searchLabel} value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-800" />
        </div>}
        <div className="max-h-[min(16rem,45dvh)] overflow-y-auto overscroll-contain">
          {visibleOptions.map(([key, optionLabel]) => (
            <button key={key} type="button" aria-pressed={value === key} onClick={() => onSelect(key, optionLabel)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary aria-pressed:bg-theme-accent-soft aria-pressed:font-semibold aria-pressed:text-theme-primary dark:hover:bg-zinc-800 dark:aria-pressed:bg-theme-primary/15 dark:aria-pressed:text-theme-dark-accent"
            >
              <span className="min-w-0 flex-1 wrap-break-word">{optionLabel}</span>
              {value === key && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </button>
          ))}
          {loadOptions && !current && <LoadingSkeleton label="Loading options" className="space-y-2 px-2.5 py-2">
            <Shimmer className="h-4 w-3/4" /><Shimmer className="h-4 w-1/2" />
          </LoadingSkeleton>}
          {current?.error && <div className="space-y-1 px-2.5 py-2 text-sm">
            <p role="alert" className="text-rose-700 dark:text-rose-300">{current.error}</p>
            <button type="button" className="cursor-pointer font-semibold underline" onClick={() => setRetry(retry + 1)}>Retry</button>
          </div>}
          {(loadOptions ? current?.options?.length === 0 : visibleOptions.length === 0) && <p role="status" className="px-2.5 py-2 text-sm text-slate-600 dark:text-zinc-400">{emptyMessage}</p>}
        </div>
        {loadOptions && (page > 1 || current?.hasMore) && <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-1 text-xs dark:border-zinc-700">
          <button type="button" disabled={page === 1 || !current} onClick={() => setPage(page - 1)} className="min-h-11 cursor-pointer rounded-lg px-2 font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50 dark:hover:bg-zinc-800">Previous</button>
          <span className="tabular-nums">Page {page}</span>
          <button type="button" disabled={!current?.hasMore} onClick={() => setPage(page + 1)} className="min-h-11 cursor-pointer rounded-lg px-2 font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50 dark:hover:bg-zinc-800">Next</button>
        </div>}
      </div>
    </dialog>
  );
}

export default function FilterDropdown({
  label, title, options, value, valueLabel, onChange, fieldClassName, hideLabel = false, triggerIcon: TriggerIcon, disabled = false,
  searchLabel, emptyMessage = 'No matches.', loadOptions,
}) {
  const labelId = useId();
  const valueId = useId();
  const dialogId = useId();
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const selectedLabel = valueLabel ?? options.find(([key]) => key === value)?.[1] ?? options[0]?.[1];

  return (
    <div className="min-w-0">
      <span id={labelId} className={hideLabel ? 'sr-only' : 'mb-1 block text-xs font-semibold'}>{label}</span>
      <button ref={triggerRef} type="button" aria-labelledby={labelId} aria-describedby={valueId}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined}
        title={TriggerIcon ? label : undefined} disabled={disabled} onClick={() => setOpen(true)}
        className={`${fieldClassName} flex cursor-pointer items-center gap-2 text-left disabled:cursor-default`}>
        <span id={valueId} className={TriggerIcon ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{selectedLabel}</span>
        {TriggerIcon ? <TriggerIcon aria-hidden="true" className="size-4 shrink-0" />
          : <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />}
      </button>
      {open && <FilterOptions id={dialogId} title={title || label} triggerRef={triggerRef} options={options} value={value}
        searchLabel={searchLabel} emptyMessage={emptyMessage} loadOptions={loadOptions}
        onSelect={(key, optionLabel) => { onChange(key, optionLabel); setOpen(false); }} onDismiss={() => setOpen(false)} />}
    </div>
  );
}
