import { useId, useRef, useState } from 'react';
import { Plus, Star, X } from 'lucide-react';
import { getFocusKeywords, MAX_FOCUS_KEYWORDS, SEO_LIMITS } from '../../../backend/shared/pageSeo.js';

const chipColors = {
  primary: 'border-teal-800 bg-teal-900 text-white dark:border-teal-700 dark:bg-teal-950',
  secondary: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200',
};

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
  const canReorder = !readOnly && !disabled && keywords.length > 1;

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
    if (!canReorder || from === to || to < 0 || to >= keywords.length) return false;
    const reordered = [...keywords];
    const [keyword] = reordered.splice(from, 1);
    reordered.splice(to, 0, keyword);
    if (reordered[0].length > SEO_LIMITS.focusKeyphrase && reordered[0] !== keywords[0]) {
      setError(`The primary keyword can have up to ${SEO_LIMITS.focusKeyphrase} characters.`);
      return false;
    }
    onChange(reordered);
    setError('');
    setNotice(`${keyword} moved to position ${to + 1}. ${reordered[0]} is the primary keyword.`);
    return true;
  }

  function startDrag(event, index) {
    if (!canReorder || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { from: index, to: index };
    setDropIndex(index);
  }

  function trackDrop(event) {
    if (!drag.current) return;
    const { clientX, clientY } = event;
    const list = listRef.current;
    const hit = document.elementFromPoint(clientX, clientY);
    const chip = hit?.closest('[data-keyword-index]');
    let target = null;
    if (list?.contains(chip)) {
      target = Number(chip.dataset.keywordIndex);
    } else if (hit === list) {
      // The wrapping list has small gaps between chips. Choose the closest edge in a gap.
      let nearest = Infinity;
      for (const item of list.children) {
        const { left, right, top, bottom } = item.getBoundingClientRect();
        const distance = Math.max(left - clientX, clientX - right, 0) + Math.max(top - clientY, clientY - bottom, 0);
        if (distance < nearest) {
          nearest = distance;
          target = Number(item.dataset.keywordIndex);
        }
      }
    }
    drag.current.to = target;
    setDropIndex(target);
  }

  function clearDrag() {
    drag.current = null;
    setDropIndex(null);
  }

  function finishDrag(event) {
    trackDrop(event);
    const target = drag.current;
    clearDrag();
    if (target?.to != null) moveKeyword(target.from, target.to);
  }

  function moveWithKeyboard(event, index) {
    if (event.target !== event.currentTarget || !event.altKey) return;
    const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const chip = event.currentTarget;
    if (moveKeyword(index, index + direction)) requestAnimationFrame(() => chip.focus({ preventScroll: true }));
  }

  function removeKeyword(keyword) {
    const remaining = keywords.filter((entry) => entry !== keyword);
    onChange(remaining);
    setError('');
    setNotice(remaining.length ? `Removed ${keyword}. ${remaining[0]} is the primary keyword.` : `Removed ${keyword}.`);
  }

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span id={`${id}-label`} className="font-semibold">Focus keywords</span>
        <span className="text-xs tabular-nums text-slate-600 dark:text-zinc-400">{keywords.length} / {MAX_FOCUS_KEYWORDS}</span>
      </div>
      {!readOnly && <p id={`${id}-help`} className="text-xs text-slate-600 dark:text-zinc-400">
        Drag to reorder. The first keyword is primary.
        <span className="sr-only"> Focus a keyword and hold Alt while pressing an arrow key to move it.</span>
      </p>}
      <div className="min-w-0 space-y-1.5 rounded-lg border border-slate-300 bg-white p-2 transition-colors focus-within:border-cyan-600 dark:border-zinc-700 dark:bg-zinc-950 dark:focus-within:border-cyan-400">
        {keywords.length > 0 ? (
          <ol ref={listRef} aria-label="Focus keyword order" className="flex flex-wrap items-start gap-1.5 pt-2.5">
            {keywords.map((keyword, index) => (
              <li key={keyword} data-keyword-index={index} aria-label={index === 0 ? `Primary keyword: ${keyword}` : keyword}
                tabIndex={canReorder ? 0 : undefined} aria-describedby={canReorder ? `${id}-help` : undefined}
                aria-keyshortcuts={canReorder ? 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown' : undefined}
                onKeyDown={canReorder ? (event) => moveWithKeyboard(event, index) : undefined}
                className={`relative flex min-w-0 max-w-full items-stretch rounded-md border ${index === 0 ? chipColors.primary : chipColors.secondary} ${dropIndex === index ? 'outline-2 outline-cyan-600 dark:outline-cyan-400' : ''}`}>
                {index === 0 && <span aria-hidden="true" className="pointer-events-none absolute -top-2.5 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-teal-900 text-amber-300 dark:bg-teal-950">
                  <Star className="size-3 fill-current" />
                </span>}
                <span title={canReorder ? 'Drag to reorder' : undefined}
                  className={`flex min-h-10 min-w-0 items-center px-2 py-1.5 text-xs font-semibold [overflow-wrap:anywhere] ${canReorder ? 'touch-none cursor-grab select-none active:cursor-grabbing' : ''}`}
                  onPointerDown={canReorder ? (event) => startDrag(event, index) : undefined}
                  onPointerMove={canReorder ? trackDrop : undefined} onPointerUp={canReorder ? finishDrag : undefined}
                  onPointerCancel={canReorder ? clearDrag : undefined} onLostPointerCapture={canReorder ? clearDrag : undefined}>
                  {keyword}
                </span>
                {!readOnly && <button type="button" className={`grid w-9 shrink-0 cursor-pointer place-items-center rounded-r-md disabled:cursor-default disabled:opacity-40 ${index === 0 ? 'hover:bg-white/15' : 'hover:bg-black/10 dark:hover:bg-white/10'}`}
                  aria-label={`Remove ${keyword}`} title={`Remove ${keyword}`} disabled={disabled} onClick={() => removeKeyword(keyword)}>
                  <X aria-hidden="true" className="size-3.5" />
                </button>}
              </li>
            ))}
          </ol>
        ) : readOnly && <p className="px-1 py-2 text-xs text-slate-600 dark:text-zinc-400">No focus keywords yet.</p>}
        {!readOnly && !atLimit && <div className="flex items-center gap-1">
          <input type="text" aria-label="Add focus keyword" aria-describedby={`${id}-help`} value={input} maxLength={SEO_LIMITS.focusKeyphrase} disabled={disabled}
            placeholder="Add a keyword" className="min-h-10 min-w-0 flex-1 rounded-md px-2 text-sm"
            onChange={(event) => { setInput(event.target.value); setError(''); }} onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.stopPropagation();
              addKeyword();
            }} />
          <button type="button" aria-label="Add keyword" className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md text-slate-700 hover:bg-slate-100 disabled:cursor-default disabled:opacity-40 dark:text-zinc-200 dark:hover:bg-zinc-800"
            disabled={disabled || !input.trim()} onClick={addKeyword}><Plus aria-hidden="true" className="size-4" /></button>
        </div>}
      </div>
      {!readOnly && keywords.length > MAX_FOCUS_KEYWORDS && <p className="text-xs text-slate-600 dark:text-zinc-400">
        Remove keywords to bring this list down to {MAX_FOCUS_KEYWORDS}.
      </p>}
      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
      <p role="status" className="sr-only">{notice}</p>
    </div>
  );
}
