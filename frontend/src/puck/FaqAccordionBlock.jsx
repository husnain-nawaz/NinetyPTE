import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function FaqAccordionBlock({ heading, allowMultiple, items, isEditing }) {
  const list = Array.isArray(items) ? items : [];
  const [openIndices, setOpenIndices] = useState(() => (list.length ? [0] : []));

  const toggleIndex = (idx) => {
    setOpenIndices((prev) => {
      if (prev.includes(idx)) return prev.filter((i) => i !== idx);
      return allowMultiple ? [...prev, idx] : [idx];
    });
  };

  if (!list.length && isEditing) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
        Add FAQ items in the right-hand panel.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {heading && <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{heading}</h2>}
      <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
        {list.map((item, idx) => {
          const isOpen = openIndices.includes(idx);
          return (
            <div key={`${item.question}-${idx}`}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleIndex(idx)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left font-bold text-slate-900 transition hover:bg-slate-50 dark:text-zinc-100 dark:hover:bg-zinc-800/70"
              >
                <span className="text-sm sm:text-base">{item.question || 'Untitled question'}</span>
                <ChevronDown className={`size-4 shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed whitespace-pre-wrap text-slate-600 dark:border-zinc-800 dark:text-zinc-300">
                  {item.answer || 'Add answer details in the properties panel.'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
