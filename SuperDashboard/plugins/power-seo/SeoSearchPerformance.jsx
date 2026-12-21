import { useState } from 'react';
import { analyzeQueryRankings, buildDashboardData, mergeGscWithAudit, trackPositionChanges } from '@power-seo/analytics';
import { readSearchConsoleCsv } from './seoSearchData';
import { BUTTON, CARD, MUTED } from './seoStyles';

const IMPORTS = [['pages', 'Current Pages CSV'], ['queries', 'Current Queries CSV'], ['previous', 'Previous Queries CSV']];
const number = new Intl.NumberFormat();

export default function SeoSearchPerformance({ auditResults, imports, setImports }) {
  const [error, setError] = useState('');
  const { pages, queries, previous } = imports;
  const dashboard = buildDashboardData({ gscPages: pages?.rows, gscQueries: queries?.rows, auditResults });
  const insights = mergeGscWithAudit(pages?.rows || [], auditResults || []);
  const ranking = analyzeQueryRankings(queries?.rows || []);
  const changes = previous && queries ? trackPositionChanges(queries.rows, previous.rows) : [];

  async function load(kind, event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Choose a CSV under 5 MB.');
      const rows = readSearchConsoleCsv(await file.text(), kind);
      setImports((current) => ({ ...current, [kind]: { file: file.name, rows } }));
      setError('');
    } catch (failure) {
      setError(failure.message);
    } finally {
      event.target.value = '';
    }
  }

  return (
    <section className={`${CARD} space-y-4 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-lg font-extrabold">Search performance</h2><p className={MUTED}>Import Search Console exports to compare clicks, impressions, ranking positions, and page audits. Files are processed locally.</p></div>
        {Object.keys(imports).length > 0 && <button type="button" className={BUTTON} onClick={() => { setImports({}); setError(''); }}>Clear imported data</button>}
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {IMPORTS.map(([kind, label]) => <label key={kind} className="min-w-0 rounded-xl border border-slate-200 p-3 text-sm font-semibold dark:border-zinc-700">
          {label}
          <input type="file" accept=".csv,text/csv" className="mt-2 block w-full min-w-0 text-xs file:mr-2 file:rounded-md file:border-0 file:bg-teal-50 file:px-2 file:py-1 file:font-semibold dark:file:bg-teal-950 dark:file:text-teal-200" onChange={(event) => load(kind, event)} />
          {imports[kind] && <span className="mt-1 block truncate text-xs font-normal text-slate-600 dark:text-zinc-400">{imports[kind].file} · {imports[kind].rows.length} rows</span>}
        </label>)}
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {pages && <>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">{[
          ['Clicks', number.format(dashboard.overview.totalClicks)], ['Impressions', number.format(dashboard.overview.totalImpressions)],
          ['Click-through rate', `${(dashboard.overview.totalClicks / (dashboard.overview.totalImpressions || 1) * 100).toFixed(2)}%`], ['Mean page position', dashboard.overview.averagePosition.toFixed(1)],
        ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950"><dt className="text-xs">{label}</dt><dd className="font-extrabold">{value}</dd></div>)}</dl>
        <h3 className="text-sm font-bold">Page opportunities</h3>
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{insights.filter(({ gscMetrics }) => gscMetrics).slice(0, 12).map(({ url, auditScore, gscMetrics, opportunities }) => <li key={url} className="space-y-1 py-2 text-xs"><p className="break-all font-semibold">{url}</p><p>{number.format(gscMetrics.clicks)} clicks · {number.format(gscMetrics.impressions)} impressions{auditScore != null && ` · Audit ${auditScore}/100`}</p>{opportunities.length > 0 && <p className="text-slate-600 dark:text-zinc-400">{opportunities.join(' ')}</p>}</li>)}</ul>
      </>}
      {queries && <div className="space-y-2">
        <h3 className="text-sm font-bold">Query positions</h3>
        <p className={MUTED}>{ranking.buckets.map(({ range, count }) => `${range}: ${count}`).join(' · ')}</p>
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{ranking.strikingDistance.slice(0, 12).map(({ query, position }) => <li key={query} className="flex justify-between gap-3 py-2 text-xs"><span>{query}</span><span className="font-semibold tabular-nums">{position.toFixed(1)}</span></li>)}</ul>
      </div>}
      {changes.length > 0 && <div className="space-y-2"><h3 className="text-sm font-bold">Position changes</h3>
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{changes.slice(0, 12).map(({ query, previousPosition, currentPosition }) => <li key={query} className="flex justify-between gap-3 py-2 text-xs"><span>{query}</span><span className="font-semibold tabular-nums">{previousPosition.toFixed(1)} → {currentPosition.toFixed(1)}</span></li>)}</ul>
      </div>}
    </section>
  );
}
