import { ApexPanelPageHeading } from '../../components/ApexPanelPagePin';
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { BookOpen, GraduationCap, Layers } from 'lucide-react';
import { PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { ChartSkeleton, LoadingNumber, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { TableViewport } from '../../components/PaginatedTable';

const BarChart = lazy(() => import('../chart-js/BarChart'));
const tracks = [
  { id: 'academic', label: QUESTION_TRACK_LABELS.academic, shortLabel: 'Academic', color: '#0e7490', Icon: GraduationCap },
  { id: 'core', label: QUESTION_TRACK_LABELS.core, shortLabel: 'Core', color: '#7c3aed', Icon: BookOpen },
];
const metrics = [{ id: 'combined', label: 'Unique active questions', Icon: Layers }, ...tracks];
const skillLabels = new Map(PRACTICE_SKILL_GROUPS.map(({ skill, label }) => [skill, label]));
const taskLabels = new Map(PRACTICE_SKILL_GROUPS.flatMap(({ skill, tasks }) => tasks.map(({ slug, title }) => [`${skill}/${slug}`, title])));
const numberFormat = new Intl.NumberFormat();
const surface = 'min-w-0 rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900';
const muted = 'text-sm text-slate-600 dark:text-zinc-400';
const selectClass = 'min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-cyan-700 dark:border-zinc-700 dark:bg-zinc-950 sm:w-auto';
const chartHeight = 'h-56 sm:h-72';

function readAnalytics(summary) {
  const totals = { academic: 0, core: 0, combined: 0 };
  const skills = new Map(PRACTICE_SKILL_GROUPS.map(({ skill, label }) => [skill, { skill, label, academic: 0, core: 0 }]));
  const tasks = new Map();
  for (const { id } of metrics) {
    for (const { skill, taskSlug, total } of summary?.[id] ?? []) {
      const count = Number(total) || 0;
      totals[id] += count;
      if (id === 'combined') continue;

      const group = skills.get(skill);
      if (group) group[id] += count;

      const key = `${skill}/${taskSlug}`;
      const task = tasks.get(key) ?? { key, skill, label: taskLabels.get(key) ?? taskSlug.replaceAll('-', ' '), academic: 0, core: 0 };
      task[id] += count;
      tasks.set(key, task);
    }
  }

  return {
    totals,
    skills: [...skills.values()],
    tasks: [...tasks.values()].sort((first, second) => first.skill.localeCompare(second.skill) || first.label.localeCompare(second.label)),
  };
}

export default function AnalyticsPanel({ darkMode, summary, pending, error, onRetry }) {
  const [track, setTrack] = useState('both');
  const [skill, setSkill] = useState('');
  const { totals, skills, tasks } = useMemo(() => readAnalytics(summary), [summary]);
  const selectedTracks = useMemo(() => track === 'both' ? tracks : tracks.filter(({ id }) => id === track), [track]);
  const chartLabels = useMemo(() => skills.map(({ label }) => label), [skills]);
  const datasets = useMemo(() => selectedTracks.map(({ id, label, color }) => ({
    label, backgroundColor: color, data: skills.map((row) => row[id]),
  })), [selectedTracks, skills]);
  const selectSkill = useCallback((index) => setSkill(skills[index].skill), [skills]);
  const chartDescription = skills.map(({ label, ...row }) => {
    const counts = selectedTracks.map(({ id, shortLabel }) => `${numberFormat.format(row[id])} ${shortLabel}`);
    return `${label}: ${counts.join(', ')}`;
  }).join('. ');
  const taskRows = tasks.filter((row) => (!skill || row.skill === skill) && selectedTracks.some(({ id }) => row[id] > 0));
  const hasChartData = datasets.some(({ data }) => data.some((count) => count > 0));
  const waiting = Boolean(pending && !summary);
  const colSpan = 2 + selectedTracks.length;

  return (
    <section aria-labelledby="apexpanel-analytics-heading" className="space-y-5">
      <header>
        <ApexPanelPageHeading id="apexpanel-analytics-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Analytics</ApexPanelPageHeading>
        <p className={`mt-1 ${muted}`}>Active practice questions in PTE Academic and PTE Core.</p>
      </header>

      {error && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
        <span>Question counts could not be loaded.</span>
        <button type="button" className="cursor-pointer font-semibold underline" onClick={onRetry}>Retry</button>
      </div>}

      <dl aria-label="Question bank totals" aria-busy={waiting} className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {metrics.map(({ id, label, Icon }) => (
          <div key={id} className={`${surface} p-3.5 sm:p-5 ${id === 'combined' ? 'col-span-2 md:col-span-1' : ''}`}>
            <dt className="flex items-center gap-2 text-sm font-semibold">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-theme-primary dark:text-theme-dark-accent" /> {label}
            </dt>
            <dd className="mt-2 min-h-8 text-2xl font-extrabold tabular-nums">
              <LoadingNumber loading={waiting} value={summary ? numberFormat.format(totals[id]) : null} fallback="Unavailable" className="w-16 max-w-full" />
            </dd>
            {id === 'combined' && <dd className="mt-1 text-xs text-slate-600 dark:text-zinc-400">Shared questions count once in this total.</dd>}
          </div>
        ))}
      </dl>

      <section aria-labelledby="analytics-skill-heading" className={`${surface} space-y-4 p-4 sm:p-5`}>
        <header className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="analytics-skill-heading" className="text-base font-bold">Questions by skill</h2>
          <label className="flex items-center gap-2 text-sm font-semibold">
            Track
            <select value={track} onChange={(event) => setTrack(event.target.value)} className={selectClass}>
              <option value="both">Both tracks</option>
              {tracks.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </header>
        {waiting ? <ChartSkeleton label="Loading question counts by skill" className={chartHeight} /> : hasChartData ? (
          <Suspense fallback={<ChartSkeleton label="Loading question chart" className={chartHeight} />}>
            <BarChart labels={chartLabels} datasets={datasets} darkMode={darkMode} className={chartHeight}
              description={`Active questions by skill. ${chartDescription}`} onSelect={selectSkill} />
          </Suspense>
        ) : (
          <p className={`${muted} ${chartHeight} grid place-items-center text-center`}>
            {summary ? 'No active questions for the selected track.' : 'Question counts are unavailable.'}
          </p>
        )}
      </section>

      <section aria-labelledby="analytics-task-heading" className={`${surface} overflow-hidden`}>
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 p-4 dark:border-zinc-800 sm:px-5">
          <h2 id="analytics-task-heading" className="text-base font-bold">Task breakdown</h2>
          <label className="flex items-center gap-2 text-sm font-semibold">
            Skill
            <select value={skill} onChange={(event) => setSkill(event.target.value)} className={selectClass}>
              <option value="">All skills</option>
              {skills.map(({ skill: id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </header>
        <TableViewport label="Question task breakdown" loading={waiting}>
          <table aria-labelledby="analytics-task-heading" className="w-full table-fixed text-left text-sm tabular-nums">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600 dark:bg-zinc-950 dark:text-zinc-300">
              <tr>
                <th scope="col" className="px-3 py-3 sm:px-5">Task type</th>
                <th scope="col" className="w-20 px-1.5 py-3 sm:w-28 sm:px-3">Skill</th>
                {selectedTracks.map(({ id, shortLabel }) => <th key={id} scope="col" className="w-17 px-2 py-3 text-right sm:w-28 sm:px-4">{shortLabel}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {waiting ? <TableRowsSkeleton cellClassName="h-12 px-3"
                cells={['h-4 w-4/5', 'h-3 w-4/5', ...selectedTracks.map(() => 'ml-auto h-3 w-9 max-w-full')]} /> : taskRows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className="break-words px-3 py-3 font-semibold sm:px-5">{row.label}</th>
                  <td className="px-1.5 py-3 sm:px-3">{skillLabels.get(row.skill) ?? row.skill}</td>
                  {selectedTracks.map(({ id }) => <td key={id} className="px-2 py-3 text-right sm:px-4">{numberFormat.format(row[id])}</td>)}
                </tr>
              ))}
              {!waiting && !taskRows.length && <tr><td colSpan={colSpan} className={`${muted} px-3 py-10 text-center`}>
                {summary ? 'No active questions match these filters.' : 'Task counts are unavailable.'}
              </td></tr>}
            </tbody>
          </table>
        </TableViewport>
      </section>
    </section>
  );
}
