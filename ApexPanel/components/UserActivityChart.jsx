import { LoadingSkeleton, Shimmer } from '../../frontend/src/components/common/LoadingSkeleton';

const periods = [
  { filter: '24h', field: 'activeLast24h', label: 'Last 24 hours' },
  { filter: '7d', field: 'activeLast7d', label: 'Last 7 days' },
  { filter: '30d', field: 'activeLast30d', label: 'Last 30 days' },
  { filter: 'logged_in', field: 'loggedInUsers', label: 'Ever signed in' },
];

const chartGrid = 'grid grid-cols-[max-content_minmax(0,1fr)_max-content] gap-x-3 sm:gap-x-4';
const muted = 'text-slate-600 dark:text-zinc-400';

export default function UserActivityChart({ cardClass, summary, activity, onSelectActivity, loading, stale }) {
  const counts = periods.map(({ field }) => Number(summary?.[field]) || 0);
  const maximum = Math.max(1, ...counts);
  const hasActivityFilter = periods.some(({ filter }) => filter === activity);

  return (
    <section aria-labelledby="user-activity-heading" className={`${cardClass} flex min-w-0 flex-col gap-2 px-3.5 py-3 shadow-xs sm:px-4`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="user-activity-heading" className="text-sm font-bold sm:text-base">Sign-in activity</h2>
        {hasActivityFilter && summary ? (
          <button type="button" onClick={() => onSelectActivity('all')}
            className="cursor-pointer rounded-md px-1.5 py-1 text-[11px] font-semibold text-theme-primary hover:bg-theme-accent-soft focus-visible:outline-2 focus-visible:outline-theme-primary dark:text-theme-dark-accent dark:hover:bg-zinc-800">
            Clear activity filter
          </button>
        ) : summary && <span className={`text-[11px] ${muted}`}>Select a bar to filter</span>}
      </div>

      {stale && <p role="status" className="text-[11px] text-amber-700 dark:text-amber-300">Showing the last loaded counts.</p>}

      {loading ? (
        <LoadingSkeleton label="Loading sign-in activity" className={`${chartGrid} flex-1`}>
          {periods.map(({ filter }) => (
            <div key={filter} className="col-span-3 grid min-h-8 grid-cols-subgrid items-center px-2">
              <Shimmer className="h-3 w-20" />
              <Shimmer className="h-2.5 w-full rounded-full" />
              <Shimmer className="h-3 w-4" />
            </div>
          ))}
        </LoadingSkeleton>
      ) : summary ? (
        <ul aria-label="Accounts by most recent sign-in" className={`${chartGrid} flex-1`}>
          {periods.map(({ filter, label }, index) => {
            const count = counts[index];
            return (
              <li key={filter} className="col-span-3 grid grid-cols-subgrid">
                <button type="button" aria-pressed={activity === filter} onClick={() => onSelectActivity(filter)}
                  className="group col-span-3 grid min-h-8 cursor-pointer grid-cols-subgrid items-center rounded-lg px-2 text-left text-xs hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary aria-pressed:bg-theme-accent-soft dark:hover:bg-zinc-800/60 dark:focus-visible:outline-theme-dark-accent dark:aria-pressed:bg-zinc-800">
                  <span className={`font-medium ${muted} group-aria-pressed:font-semibold group-aria-pressed:text-slate-900 dark:group-aria-pressed:text-zinc-100`}>{label}</span>
                  <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-slate-100 group-aria-pressed:bg-white/70 dark:bg-zinc-800 dark:group-aria-pressed:bg-zinc-700">
                    <span className="block h-full rounded-full bg-theme-primary/50 transition-colors group-hover:bg-theme-primary/75 group-aria-pressed:bg-theme-primary dark:bg-theme-dark-accent/50 dark:group-hover:bg-theme-dark-accent/75 dark:group-aria-pressed:bg-theme-dark-accent motion-reduce:transition-none"
                      style={{ width: `${count / maximum * 100}%` }} />
                  </span>
                  <span className="min-w-8 text-right text-sm font-semibold tabular-nums">{count.toLocaleString()}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={`grid min-h-28 flex-1 place-items-center text-center text-xs ${muted}`}>Sign-in activity unavailable.</p>
      )}
    </section>
  );
}
