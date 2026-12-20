import { ChevronDown } from 'lucide-react';
import { QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';

export default function QuestionTrackSelect({ value, onChange, disabled, locked, className = '' }) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <select
        aria-label="Question bank track"
        value={value}
        disabled={Boolean(disabled || locked)}
        onChange={(event) => onChange(event.target.value)}
        className={`admin-track-select flex h-9 w-full cursor-pointer appearance-none items-center rounded-xl border border-cyan-200 bg-white ps-3 text-left text-xs font-bold text-cyan-800 shadow-xs hover:border-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default dark:border-cyan-500/30 dark:bg-zinc-900 dark:text-cyan-300 dark:scheme-dark ${locked ? 'pe-3' : 'pe-8'} ${disabled ? 'opacity-60' : ''}`}
      >
        {Object.entries(QUESTION_TRACK_LABELS).map(([track, label]) => (
          <option key={track} value={track}>{label}</option>
        ))}
      </select>
      {!locked && <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-cyan-700 dark:text-cyan-300" />}
    </div>
  );
}
