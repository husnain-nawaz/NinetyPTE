import { useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Plus, X } from 'lucide-react';
import { getFocusKeywords, MAX_FOCUS_KEYWORDS, SEO_LIMITS } from '../../../backend/shared/pageSeo.js';

const iconButton = 'grid size-10 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-slate-100 disabled:cursor-default disabled:opacity-30 dark:hover:bg-zinc-800';

export default function FocusKeywordsField({ seo, onChange, readOnly, disabled }) {
  const id = useId();
  const keywords = getFocusKeywords(seo);
  const listRef = useRef(null);
  const drag = useRef(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dropIndex, setDropIndex] = useState(null);
  const atLimit = keywords.length >= MAX_FOCUS_KEYWORDS;

  function addKeyword() {
    const keyword = input.trim().replace(/\s+/g, ' ');
    if (!keyword || atLimit || disabled) return;
    if (keyword.includes(',')) {
      setError('Add one keyword at a time.');
      return;
    }
    if (keywords.some((entry) => entry.toLowerCase() === keyword.toLowerCase())) {
      setError('This keyword is already in the list.');
      return;
    }
    onChange([...keywords, keyword]);
    setInput('');
    setError('');
    setNotice(`Added ${keyword} as the ${keywords.length ? 'last secondary keyword' : 'primary keyword'}.`);
  }

  function moveKeyword(from, to) {
    if (disabled || from === to || to < 0 || to >= keywords.length) return;
    const reordered = [...keywords];
    const [keyword] = reordered.splice(from, 1);
    reordered.splice(to, 0, keyword);
    if (reordered[0].length > SEO_LIMITS.focusKeyphrase && reordered[0] !== keywords[0]) {
      setError(`The primary keyword can have up to ${SEO_LIMITS.focusKeyphrase} characters.`);
      return;
    }
    onChange(reordered);
    setError('');
    setNotice(`${keyword} moved to position ${to + 1}. ${reordered[0]} is the primary keyword.`);
  }

  function trackDrop(event) {
    if (!drag.current) return;
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-keyword-index]');
    const target = listRef.current?.contains(row) ? Number(row.dataset.keywordIndex) : null;
    drag.current.to = target;
    setDropIndex(target);
  }

  function clearDrag() {
    drag.current = null;
    setDropIndex(null);
  }

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span id={`${id}-label`} className="font-semibold">Focus keywords</span>
        <span className="text-xs tabular-nums text-slate-600 dark:text-zinc-400">{keywords.length} / {MAX_FOCUS_KEYWORDS}</span>
      </div>
      {!readOnly && <p id={`${id}-help`} className="text-xs text-slate-600 dark:text-zinc-400">
        Put your main keyword first. Drag to reorder or use the arrows.
      </p>}
      {keywords.length > 0 ? (
        <ol ref={listRef} aria-label="Focus keyword order" className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-zinc-700 dark:border-zinc-700">
          {keywords.map((keyword, index) => (
            <li key={keyword} data-keyword-index={index}
              className={`flex min-w-0 items-center gap-1 px-1.5 py-1.5 ${dropIndex === index ? 'bg-cyan-50 outline-2 -outline-offset-2 outline-cyan-600 dark:bg-cyan-950/70' : ''}`}>
              {!readOnly && keywords.length > 1 && <span aria-hidden="true" title="Drag to reorder"
                className={`grid h-10 w-7 shrink-0 touch-none select-none place-items-center text-slate-500 dark:text-zinc-400 ${disabled ? '' : 'cursor-grab active:cursor-grabbing'}`}
                onPointerDown={(event) => {
                  if (disabled || !event.isPrimary || event.button !== 0) return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  drag.current = { from: index, to: index };
                  setDropIndex(index);
                }}
                onPointerMove={trackDrop}
                onPointerUp={(event) => {
                  trackDrop(event);
                  const target = drag.current;
                  clearDrag();
                  if (target?.to != null) moveKeyword(target.from, target.to);
                }}
                onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}>
                <GripVertical className="size-4" />
              </span>}
              <div className="min-w-0 flex-1 py-1 pl-1 [overflow-wrap:anywhere]">
                <p className="text-sm font-semibold">{keyword}</p>
                <p className={`text-xs ${index === 0 ? 'font-semibold text-cyan-800 dark:text-cyan-300' : 'text-slate-600 dark:text-zinc-400'}`}>
                  {index === 0 ? 'Primary' : 'Secondary'}
                </p>
              </div>
              {!readOnly && <div className="flex shrink-0">
                {keywords.length > 1 && <>
                  <button type="button" className={iconButton} aria-label={`Move ${keyword} up`} title="Move up"
                    disabled={disabled || index === 0} onClick={() => moveKeyword(index, index - 1)}><ArrowUp aria-hidden="true" className="size-4" /></button>
                  <button type="button" className={iconButton} aria-label={`Move ${keyword} down`} title="Move down"
                    disabled={disabled || index === keywords.length - 1} onClick={() => moveKeyword(index, index + 1)}><ArrowDown aria-hidden="true" className="size-4" /></button>
                </>}
                <button type="button" className={iconButton} aria-label={`Remove ${keyword}`} title="Remove keyword" disabled={disabled}
                  onClick={() => {
                    const remaining = keywords.filter((entry) => entry !== keyword);
                    onChange(remaining);
                    setError('');
                    setNotice(remaining.length ? `Removed ${keyword}. ${remaining[0]} is the primary keyword.` : `Removed ${keyword}.`);
                  }}><X aria-hidden="true" className="size-4" /></button>
              </div>}
            </li>
          ))}
        </ol>
      ) : readOnly && <p className="text-xs text-slate-600 dark:text-zinc-400">No focus keywords yet.</p>}
      {!readOnly && (atLimit ? <p className="text-xs text-slate-600 dark:text-zinc-400">
        {keywords.length > MAX_FOCUS_KEYWORDS ? `Remove keywords to bring this list down to ${MAX_FOCUS_KEYWORDS}.` : 'Keyword limit reached.'}
      </p> : <div className="flex flex-wrap items-center gap-2">
        <input type="text" aria-label="Add focus keyword" aria-describedby={`${id}-help`} value={input} maxLength={SEO_LIMITS.focusKeyphrase} disabled={disabled}
          placeholder="e.g. PTE Core speaking practice" className="min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          onChange={(event) => { setInput(event.target.value); setError(''); }} onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            addKeyword();
          }} />
        <button type="button" className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 px-2.5 text-xs font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800"
          disabled={disabled || !input.trim()} onClick={addKeyword}>
          <Plus aria-hidden="true" className="size-4" /> Add
        </button>
      </div>)}
      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
      <p role="status" className="sr-only">{notice}</p>
    </div>
  );
}
