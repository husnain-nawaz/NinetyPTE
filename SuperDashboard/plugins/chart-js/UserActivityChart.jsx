import { useCallback, useMemo } from 'react';
import BarChart from './BarChart';

const ACTIVITY_PERIODS = [
  { filter: '24h', field: 'activeLast24h', label: 'Last 24 hours' },
  { filter: '7d', field: 'activeLast7d', label: 'Last 7 days' },
  { filter: '30d', field: 'activeLast30d', label: 'Last 30 days' },
  { filter: 'logged_in', field: 'loggedInUsers', label: 'Ever signed in' },
];

export default function UserActivityChart({ darkMode, summary, activity, onSelectActivity, stale }) {
  const periods = useMemo(() => ACTIVITY_PERIODS
    .filter(({ field }) => summary[field] != null)
    .map(({ filter, field, label }) => ({ filter, label, count: Number(summary[field]) })), [summary]);
  const labels = useMemo(() => periods.map(({ label }) => label), [periods]);
  const datasets = useMemo(() => [{
    label: 'Accounts',
    data: periods.map(({ count }) => count),
    backgroundColor: periods.map(({ filter }) => filter === activity
      ? (darkMode ? '#22d3ee' : '#0e7490')
      : (darkMode ? '#64748b' : '#94a3b8')),
  }], [activity, darkMode, periods]);

  const selectBar = useCallback((index) => onSelectActivity(periods[index].filter), [onSelectActivity, periods]);
  if (!periods.length) return null;

  return (
    <section aria-labelledby="user-activity-heading" className={`space-y-3 rounded-2xl border p-4 shadow-xs sm:p-5 ${
      darkMode ? 'border-zinc-800 bg-[#14171c]' : 'border-slate-200 bg-white'
    }`}>
      <div>
        <h2 id="user-activity-heading" className="text-base font-bold">Sign-in activity</h2>
        <p className={`mt-1 text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-600'}`}>
          Each period counts accounts by their most recent sign-in. Select a period to filter the users table.
        </p>
        {stale && <p role="status" className="mt-1 text-xs text-amber-700 dark:text-amber-400">Showing the last loaded counts.</p>}
      </div>

      {periods.some(({ count }) => count > 0) ? (
        <BarChart
          labels={labels}
          datasets={datasets}
          darkMode={darkMode}
          description="Accounts by login period. The counts and filters are available in the buttons below."
          onSelect={selectBar}
          className="h-48 sm:h-56"
        />
      ) : (
        <p className={`text-sm ${darkMode ? 'text-zinc-400' : 'text-slate-600'}`}>No sign-ins have been recorded yet.</p>
      )}

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {periods.map(({ filter, label, count }) => (
          <li key={filter}>
            <button
              type="button"
              aria-pressed={activity === filter}
              onClick={() => onSelectActivity(filter)}
              className={`flex size-full min-h-12 cursor-pointer flex-wrap items-center justify-between gap-1 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold hover:border-cyan-500 ${
                activity === filter
                  ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300'
                  : 'border-slate-200 text-slate-700 dark:border-zinc-700 dark:text-zinc-300'
              }`}
            >
              <span>{label}</span>
              <span className="font-bold tabular-nums">{count.toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
