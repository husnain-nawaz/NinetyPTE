import { LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import QuestionDifficultyBadge from './QuestionDifficultyBadge';

/**
 * Shared parent question status strip inherited by all 20 Speaking, Writing, Reading,
 * and Listening practice modules directly beneath the teal question header bar.
 */
export default function PracticeStatusRow({
  status,
  question,
  practicedCount = Number(question?.practicedCount || 0),
  showNew = true,
}) {
  return (
    <div className="flex flex-col items-start gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold text-slate-600 dark:text-zinc-300">
        {status}
      </div>

      <div className="flex flex-wrap items-center gap-2 relative">
        <QuestionDifficultyBadge difficulty={question?.difficulty} />

        {showNew && question?.isNew && !question.practiceCountLoading && practicedCount === 0 && (
          <span className="rounded border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-500 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
            New
          </span>
        )}

        {(question?.prediction || question?.newPrediction) && (
          <span className="rounded bg-[#e3f4f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#1ea7a1] dark:bg-teal-950/60 dark:text-teal-300">
            Prediction
          </span>
        )}

        {(question?.practiceCountLoading || practicedCount > 0) && (
          <span className="rounded bg-[#dff5e3] px-2.5 py-0.5 text-[11px] font-semibold text-[#289c46] dark:bg-emerald-950/60 dark:text-emerald-300">
            Practiced (<LoadingNumber loading={question?.practiceCountLoading} value={practicedCount} />)
          </span>
        )}
      </div>
    </div>
  );
}
