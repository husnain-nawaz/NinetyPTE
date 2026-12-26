import { MOCK_DIFFICULTY_LABELS } from '../../backend/shared/mockTestPlans.js';
import './difficulty.css';

export default function DifficultyBadge({ difficulty, fallback = null }) {
  if (!Object.hasOwn(MOCK_DIFFICULTY_LABELS, difficulty)) return fallback;

  return <span data-apex-difficulty={difficulty}
    className="apex-difficulty-badge inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold">
    {MOCK_DIFFICULTY_LABELS[difficulty]}
  </span>;
}

export function DifficultySelect({ value, emptyLabel, ...props }) {
  return <select {...props} value={value} data-apex-difficulty={value || undefined}>
    {emptyLabel && <option value="" data-apex-difficulty="">{emptyLabel}</option>}
    {Object.entries(MOCK_DIFFICULTY_LABELS).map(([level, label]) => (
      <option key={level} value={level} data-apex-difficulty={level}>{label}</option>
    ))}
  </select>;
}
