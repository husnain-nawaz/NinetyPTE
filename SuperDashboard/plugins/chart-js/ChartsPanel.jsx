import { useMemo } from 'react';
import { PRACTICE_SKILL_GROUPS } from '../../data/practiceTasksMeta';
import { ChartSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import BarChart from './BarChart';

const TRACKS = [
  { id: 'academic', label: 'PTE Academic' },
  { id: 'core', label: 'PTE Core' },
];

function getSkillCounts(summary) {
  const counts = new Map(PRACTICE_SKILL_GROUPS.map(({ skill, label }) => [skill, {
    skill, label, academic: 0, core: 0,
  }]));

  for (const { id } of TRACKS) {
    for (const { skill, total } of summary?.[id] || []) {
      const row = counts.get(skill);
      if (row) row[id] += Number(total || 0);
    }
  }

  return [...counts.values()];
}

export default function ChartsPanel({ darkMode, summary, pending, error, onRetry }) {
  const rows = useMemo(() => getSkillCounts(summary), [summary]);
  const labels = useMemo(() => rows.map(({ label }) => label), [rows]);
  const datasets = useMemo(() => TRACKS.map(({ id, label }) => ({
    label,
    data: rows.map((row) => row[id]),
  })), [rows]);

  return (
    <section aria-labelledby="admin-charts-heading" className="space-y-5">
      <h1 id="admin-charts-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Charts</h1>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div>
          <h2 className="text-base font-bold">Active practice questions by skill</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Questions available in both tracks count toward each track.</p>
        </div>

        {pending && (
          <>
            <ChartSkeleton label="Loading question counts" />
            <div aria-hidden="true" className="divide-y divide-slate-100 dark:divide-zinc-800">
              {rows.map(({ skill }) => (
                <div key={skill} className="grid grid-cols-3 gap-4 py-2">
                  <Shimmer className="h-5 w-1/2" />
                  <Shimmer className="ml-auto h-5 w-1/3" />
                  <Shimmer className="ml-auto h-5 w-1/3" />
                </div>
              ))}
            </div>
          </>
        )}
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <span>Question counts could not be loaded.</span>
            <button type="button" onClick={onRetry} className="cursor-pointer font-semibold underline">Retry</button>
          </div>
        )}
        {!pending && !error && summary && (
          <>
            {rows.some(({ academic, core }) => academic > 0 || core > 0) ? (
              <BarChart
                labels={labels}
                datasets={datasets}
                darkMode={darkMode}
                description="Bar chart of active practice questions by skill and track. Counts are available in the table below."
              />
            ) : (
              <p role="status" className="text-sm text-slate-600 dark:text-zinc-400">There are no active questions in either track yet.</p>
            )}

            <table className="w-full border-collapse text-left text-sm tabular-nums">
              <caption className="sr-only">Active practice question counts by skill and track</caption>
              <thead className="border-b border-slate-200 dark:border-zinc-700">
                <tr>
                  <th scope="col" className="py-2">Skill</th>
                  {TRACKS.map(({ id, label }) => <th key={id} scope="col" className="py-2 text-right">{label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {rows.map((row) => (
                  <tr key={row.skill}>
                    <th scope="row" className="py-2 font-medium">{row.label}</th>
                    {TRACKS.map(({ id }) => <td key={id} className="py-2 text-right">{row[id].toLocaleString()}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </section>
  );
}
