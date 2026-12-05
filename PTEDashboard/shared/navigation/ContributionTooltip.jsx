import { ANALYTICS_SKILL_COLORS } from '../analytics/analyticsConstants';

/**
 * Floating Contribution breakdown popover shown on hover over Mega Menu weight percentages.
 */
export default function ContributionTooltip({ weights = [] }) {
  if (!Array.isArray(weights) || !weights.length) return null;

  return (
    <div
      role="tooltip"
      className="pointer-events-none hidden group-hover/weights:block group-focus-within/weights:block absolute z-50 w-[225px] rounded-2xl border border-slate-100 dark:border-zinc-700 bg-white dark:bg-[#181c23] p-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.14)] sm:right-full sm:mr-3 sm:top-1/2 sm:-translate-y-1/2 max-sm:right-0 max-sm:top-full max-sm:mt-2 text-left"
    >
      {/* Right-pointing caret matching desktop placement beside percentage group */}
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -right-1.5 top-1/2 -translate-y-1/2 size-3 rotate-45 border-t border-r border-slate-100 dark:border-zinc-700 bg-white dark:bg-[#181c23]"
      />

      <p className="text-sm font-bold text-[#f08b57] mb-2.5">Contribution</p>

      <div className="space-y-2">
        {weights.map((w, idx) => {
          const hex = ANALYTICS_SKILL_COLORS[w.color] || '#eb8c44';
          const numericPct = Math.max(0, Math.min(100, parseFloat(w.pct) || 0));

          return (
            <div key={`${w.color}-${idx}`} className="flex items-center gap-2.5 text-xs">
              <span className="w-16 shrink-0 font-semibold text-slate-600 dark:text-zinc-300">
                {w.color}
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${numericPct}%`, backgroundColor: hex }}
                />
              </div>
              <span
                className="w-8 text-right italic font-bold tabular-nums shrink-0"
                style={{ color: hex }}
              >
                {w.pct}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
