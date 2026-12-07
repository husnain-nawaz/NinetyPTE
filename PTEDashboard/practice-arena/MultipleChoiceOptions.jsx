import { useId } from 'react';
import { Check, X } from 'lucide-react';

export default function MultipleChoiceOptions({ options, stem, singleChoice, twoColumns, selected, onChange, showAnswer }) {
  const groupId = useId();
  return (
    <div role="group" aria-labelledby={stem ? groupId : undefined} aria-label={stem ? undefined : 'Answer options'}
      className="min-w-0 overflow-hidden rounded-xl border border-teal-200 bg-white dark:border-teal-900 dark:bg-[#1f1f1f]">
      {stem && (
        <h2 id={groupId} className="border-b border-teal-100 bg-teal-50/60 px-4 py-3.5 text-center text-base font-semibold text-slate-900 wrap-anywhere dark:border-teal-900 dark:bg-teal-950/40 dark:text-zinc-100">
          {stem}
        </h2>
      )}
      <div className={`grid grid-cols-1 gap-2.5 p-3 sm:p-4 ${twoColumns ? 'md:grid-cols-2' : ''}`}>
        {options.map(option => {
          const checked = selected.includes(option.id);
          const correct = showAnswer && option.correct;
          const incorrect = showAnswer && checked && !option.correct;
          const tone = correct
            ? 'border-emerald-400 bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950'
            : incorrect
              ? 'border-rose-400 bg-rose-100 dark:border-rose-700 dark:bg-rose-950'
              : checked
                ? 'border-teal-500 bg-teal-50 dark:border-teal-600 dark:bg-teal-950/60'
                : 'border-slate-200 bg-white dark:border-zinc-700 dark:bg-zinc-900';

          return (
            <label key={option.id} className="group flex min-w-0 cursor-pointer items-center gap-2.5">
              <input type={singleChoice ? 'radio' : 'checkbox'} name={groupId} checked={checked}
                onChange={event => {
                  const add = event.target.checked;
                  onChange(previous => singleChoice ? [option.id] : add
                    ? [...previous, option.id]
                    : previous.filter(id => id !== option.id));
                }}
                className="size-4 shrink-0 accent-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
              />
              <span className={`flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-lg border px-2.5 py-2 text-sm text-slate-800 transition group-hover:border-teal-500 sm:text-[15px] dark:text-zinc-100 ${tone}`}>
                <span className={`grid size-8 shrink-0 place-items-center rounded-md font-bold ${correct
                  ? 'bg-emerald-700 text-white'
                  : incorrect
                    ? 'bg-rose-700 text-white'
                    : checked
                      ? 'bg-teal-700 text-white'
                      : 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200'}`}>{option.id}</span>
                <span className="min-w-0 flex-1 wrap-anywhere">{option.label}</span>
                {correct && <>
                  <Check aria-hidden="true" className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                  <span className="sr-only">Correct option</span>
                </>}
                {incorrect && <>
                  <X aria-hidden="true" className="size-4 shrink-0 text-rose-700 dark:text-rose-300" />
                  <span className="sr-only">Incorrect option</span>
                </>}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
