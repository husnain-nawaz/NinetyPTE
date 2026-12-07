import { useId } from 'react';
import { Check, X } from 'lucide-react';

/**
 * Shared parent MCQ options card inherited by all Reading and Listening choice tasks
 * (2 options per row when `twoColumns` is set for Listening Multiple Choice, Multiple Answers).
 */
export default function MultipleChoiceOptions({ options, stem, singleChoice, twoColumns, selected, onChange, showAnswer }) {
  const groupId = useId();
  return (
    <div
      role="group"
      aria-labelledby={stem ? groupId : undefined}
      aria-label={stem ? undefined : 'Answer options'}
      className="min-w-0 overflow-hidden rounded-xl border border-[#8ce2dc] bg-white dark:border-teal-900 dark:bg-[#1a1f27]"
    >
      {stem && (
        <h2
          id={groupId}
          className="border-b border-[#8ce2dc] bg-white px-4 py-3.5 text-center text-base font-bold text-slate-900 wrap-anywhere dark:border-teal-900 dark:bg-[#1a1f27] dark:text-zinc-100"
        >
          {stem}
        </h2>
      )}
      <div className={`grid grid-cols-1 gap-x-8 gap-y-3.5 px-4 py-4 sm:px-6 ${twoColumns ? 'md:grid-cols-2' : ''}`}>
        {options.map((option) => {
          const checked = selected.includes(option.id);
          const correct = showAnswer && option.correct;
          const incorrect = showAnswer && checked && !option.correct;

          const cardTone = correct
            ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/70'
            : incorrect
              ? 'border-rose-400 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/60'
              : checked
                ? 'border-[#00b8be] bg-[#effcfc] dark:border-teal-500 dark:bg-teal-950/50'
                : 'border-[#8be3e5] bg-white group-hover:border-[#00c4c9] dark:border-zinc-700 dark:bg-zinc-900 dark:group-hover:border-teal-500';

          const badgeTone = correct
            ? 'bg-emerald-600 text-white'
            : incorrect
              ? 'bg-rose-600 text-white'
              : checked
                ? 'bg-[#00a6ac] text-white'
                : 'bg-[#00c4c9] text-white';

          return (
            <label key={option.id} className="group flex min-w-0 cursor-pointer items-center gap-3">
              <span className="relative flex size-[18px] shrink-0 items-center justify-center">
                <input
                  type={singleChoice ? 'radio' : 'checkbox'}
                  name={groupId}
                  checked={checked}
                  onChange={(event) => {
                    const add = event.target.checked;
                    onChange((previous) =>
                      singleChoice
                        ? [option.id]
                        : add
                          ? [...previous, option.id]
                          : previous.filter((id) => id !== option.id)
                    );
                  }}
                  className={`peer size-[18px] cursor-pointer appearance-none border-[1.5px] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00c4c9] ${
                    singleChoice ? 'rounded-full' : 'rounded-[3px]'
                  } ${
                    checked
                      ? 'border-[#00c4c9] bg-[#00c4c9]'
                      : 'border-[#48cfd2] bg-white group-hover:border-[#00b8be] dark:border-teal-600 dark:bg-zinc-900'
                  }`}
                />
                {checked && (
                  singleChoice ? (
                    <span aria-hidden="true" className="pointer-events-none absolute size-2 rounded-full bg-white" />
                  ) : (
                    <Check aria-hidden="true" className="pointer-events-none absolute size-3.5 stroke-[3] text-white" />
                  )
                )}
              </span>

              <span className={`flex min-h-[44px] min-w-0 flex-1 items-stretch overflow-hidden rounded-lg border transition ${cardTone}`}>
                <span className={`flex w-11 shrink-0 items-center justify-center text-sm font-semibold ${badgeTone}`}>
                  {option.id}
                </span>
                <span className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 sm:text-[15px] dark:text-zinc-100">
                  <span className="min-w-0 flex-1 wrap-anywhere">{option.label}</span>
                  {correct && (
                    <>
                      <Check aria-hidden="true" className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      <span className="sr-only">Correct option</span>
                    </>
                  )}
                  {incorrect && (
                    <>
                      <X aria-hidden="true" className="size-4 shrink-0 text-rose-700 dark:text-rose-300" />
                      <span className="sr-only">Incorrect option</span>
                    </>
                  )}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
