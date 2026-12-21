import { useState } from 'react';
import { ChartNoAxesCombined, FileSpreadsheet } from 'lucide-react';
import { analyzeQueryRankings, buildDashboardData, mergeGscWithAudit, trackPositionChanges } from '@power-seo/analytics';
import { readSearchConsoleCsv } from './seoSearchData';
import { BUTTON, CARD } from './seoStyles';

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
      <div className="seo-section-header">
        <div className="seo-section-label"><span className="seo-section-icon"><ChartNoAxesCombined aria-hidden="true" /></span><div><h2 className="seo-section-title">Search performance</h2><p className="seo-muted mt-0.5 text-xs">Compare Search Console exports with audit results. CSV files stay in this browser.</p></div></div>
        {Object.keys(imports).length > 0 && <button type="button" className={BUTTON} onClick={() => { setImports({}); setError(''); }}>Clear imported data</button>}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {IMPORTS.map(([kind, label]) => <label key={kind} className="seo-subtle seo-divider flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border border-dashed p-3.5 hover:border-[var(--seo-ring)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--seo-ring)]">
          <span className="seo-section-icon"><FileSpreadsheet aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{label}</span>
            <span className="seo-muted mt-1 block truncate text-xs">{imports[kind] ? `${imports[kind].file} · ${imports[kind].rows.length} rows` : 'Choose a CSV'}</span>
          </span>
          <input aria-label={label} type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => load(kind, event)} />
        </label>)}
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {pages && <>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">{[
          ['Clicks', number.format(dashboard.overview.totalClicks)], ['Impressions', number.format(dashboard.overview.totalImpressions)],
          ['Click-through rate', `${(dashboard.overview.totalClicks / (dashboard.overview.totalImpressions || 1) * 100).toFixed(2)}%`], ['Mean page position', dashboard.overview.averagePosition.toFixed(1)],
        ].map(([label, value]) => <div key={label} className="seo-divider rounded-xl border p-3.5"><dt className="seo-muted text-xs">{label}</dt><dd className="mt-1 text-xl font-extrabold tabular-nums">{value}</dd></div>)}</dl>
        <h3 className="text-sm font-bold">Page opportunities</h3>
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{insights.filter(({ gscMetrics }) => gscMetrics).slice(0, 12).map(({ url, auditScore, gscMetrics, opportunities }) => <li key={url} className="space-y-1 py-2 text-xs"><p className="break-all font-semibold">{url}</p><p>{number.format(gscMetrics.clicks)} clicks · {number.format(gscMetrics.impressions)} impressions{auditScore != null && ` · Audit ${auditScore}/100`}</p>{opportunities.length > 0 && <p className="text-slate-600 dark:text-zinc-400">{opportunities.join(' ')}</p>}</li>)}</ul>
      </>}
      {queries && <div className="space-y-2">
        <h3 className="text-sm font-bold">Query positions</h3>
        <dl className="seo-subtle seo-divider grid grid-cols-2 gap-3 rounded-xl border p-3.5 sm:grid-cols-4" aria-label="Query ranking distribution">
          {ranking.buckets.map(({ range, count }) => <div key={range} className="min-w-0">
            <div className="mb-1.5 flex justify-between gap-2 text-xs"><dt className="seo-muted">{range}</dt><dd className="font-bold tabular-nums">{count}</dd></div>
            <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-[var(--seo-border)]"><div className="h-full rounded-full bg-[var(--seo-accent)]" style={{ width: `${count / Math.max(ranking.totalQueries, 1) * 100}%` }} /></div>
          </div>)}
        </dl>
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{ranking.strikingDistance.slice(0, 12).map(({ query, position }) => <li key={query} className="flex justify-between gap-3 py-2 text-xs"><span>{query}</span><span className="font-semibold tabular-nums">{position.toFixed(1)}</span></li>)}</ul>
      </div>}
      {changes.length > 0 && <div className="space-y-2"><h3 className="text-sm font-bold">Position changes</h3>
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{changes.slice(0, 12).map(({ query, previousPosition, currentPosition }) => <li key={query} className="flex justify-between gap-3 py-2 text-xs"><span>{query}</span><span className="font-semibold tabular-nums">{previousPosition.toFixed(1)} → {currentPosition.toFixed(1)}</span></li>)}</ul>
      </div>}
    </section>
  );
}
