import { useId, useRef, useState } from 'react';
import { Check, ChevronsUpDown, FileText, Search, X } from 'lucide-react';
import { CARD } from './seoStyles';

const PAGE_STATUS = { published: 'Published', draft: 'Draft', scheduled: 'Scheduled' };

export default function SeoPagePicker({ groups, selected, status, onSelect, trigger, pageList }) {
  const id = useId();
  const dialog = useRef(null);
  const search = useRef(null);
  const list = useRef(null);
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const filtered = term ? groups.map((group) => ({
    ...group,
    pages: group.pages.filter(({ title, path }) => `${title} ${path}`.toLowerCase().includes(term)),
  })).filter(({ pages }) => pages.length) : groups;
  const firstMatch = filtered[0]?.pages[0];

  function open() {
    setQuery('');
    dialog.current.showModal();
    search.current.focus();
  }

  function choose(path) {
    if (path === selected.path || onSelect(path)) dialog.current.close();
  }

  function browse(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = [...list.current.querySelectorAll('button')];
    const index = buttons.indexOf(event.target);
    const next = event.key === 'ArrowDown' ? buttons[index + 1] : buttons[index - 1] || search.current;
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  return (
    <>
      <button ref={trigger} type="button" onClick={open} aria-haspopup="dialog" aria-controls={id} aria-label={`Choose page, current page ${selected.title}`}
        className="seo-picker-trigger flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-left">
        <span className="seo-section-icon"><FileText aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold sm:text-base">{selected.title}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-2">
            <span className="seo-muted truncate font-mono text-xs">{selected.path}</span>
            {PAGE_STATUS[status] && <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold ${status === 'published' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200'}`}><span aria-hidden="true" className="size-1 rounded-full bg-current" />{PAGE_STATUS[status]}</span>}
          </span>
        </span>
        <ChevronsUpDown aria-hidden="true" className="seo-muted size-4 shrink-0" />
      </button>
      <dialog id={id} ref={dialog} onClose={() => trigger.current?.focus({ preventScroll: true })} aria-labelledby={`${id}-title`}
        className={`seo-picker-dialog ${CARD} m-auto h-[min(36rem,85dvh)] w-[calc(100%-2rem)] max-w-lg overflow-hidden p-0 open:flex open:flex-col`}>
        <div className="seo-divider flex items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-5">
          <h2 id={`${id}-title`} className="seo-section-title">Choose a page</h2>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close page picker" className="seo-button grid size-8 cursor-pointer place-items-center rounded-lg"><X aria-hidden="true" className="size-4" /></button>
        </div>
        <div className="seo-divider border-b px-4 py-3 sm:px-5">
          <div className="relative">
            <Search aria-hidden="true" className="seo-muted pointer-events-none absolute inset-s-3 top-3 size-4" />
            <input ref={search} type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title or URL" aria-label="Search website pages"
              className="seo-input w-full py-2.5 ps-9 pe-3 text-sm"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && firstMatch) { event.preventDefault(); choose(firstMatch.path); }
                if (event.key === 'ArrowDown') browse(event);
              }} />
          </div>
        </div>
        <div ref={list} onKeyDown={browse} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3 [scrollbar-gutter:stable]">
          {pageList.pending ? <p role="status" className="seo-muted px-2 text-xs">Loading managed pages…</p> : pageList.error && (
            <p role="alert" className="px-2 text-xs text-rose-700 dark:text-rose-300">Managed pages could not be listed. <button type="button" className="cursor-pointer font-semibold underline" onClick={pageList.refresh}>Retry</button></p>
          )}
          {!firstMatch && !pageList.pending && <p role="status" className="seo-muted px-2 py-5 text-center text-sm">No pages match your search.</p>}
          {filtered.map(({ label, pages }) => (
            <div key={label}>
              <h3 className="seo-muted px-2.5 pb-1 text-xs font-semibold">{label}</h3>
              <ul>
                {pages.map(({ title, path, status }) => (
                  <li key={path}>
                    <button type="button" onClick={() => choose(path)} aria-current={path === selected.path ? 'page' : undefined} data-selected={path === selected.path}
                      className="seo-picker-option flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{title}</span>
                        <span className="seo-muted block truncate font-mono text-xs">{path}</span>
                      </span>
                      {status !== 'published' && PAGE_STATUS[status] && <span className="seo-muted text-xs">{PAGE_STATUS[status]}</span>}
                      {path === selected.path && <Check aria-hidden="true" className="size-4 shrink-0" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}
