const DIFFICULTY_COLORS = {
  Easy: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  Medium: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300',
  Difficult: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300',
};

export default function QuestionDifficultyBadge({ difficulty }) {
  const colors = DIFFICULTY_COLORS[difficulty];
  if (!colors) return null;

  return (
    <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${colors}`}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {difficulty}
    </span>
  );
}
