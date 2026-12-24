import { useCallback, useMemo, useState } from 'react';
import { Download, Files, Gauge, Play, ScanSearch, Square, Unlink } from 'lucide-react';
import { generateImageSitemap } from '@power-seo/images';
import PublicPagePreview from './PublicPagePreview';
import { downloadSeoFile } from './seoFiles';
import { readSeoSnapshot } from './seoInspection';
import { BUTTON, CARD, INPUT, PRIMARY } from './seoStyles';

const BATCH_SIZE = 3;

function AuditFrame({ runId, path, finish }) {
  const ready = useCallback((document, main) => {
    try { finish(runId, path, { snapshot: readSeoSnapshot(document, main) }); }
    catch { finish(runId, path, { error: 'Could not read the page.' }); }
  }, [finish, path, runId]);
  const error = useCallback((message) => finish(runId, path, { error: message }), [finish, path, runId]);
  return <PublicPagePreview path={path} onReady={ready} onError={error} />;
}

export function SeoAuditFrames({ crawl, finish }) {
  return crawl?.queue.slice(0, BATCH_SIZE).map((path) => <AuditFrame key={`${crawl.id}-${path}`} runId={crawl.id} path={path} finish={finish} />);
}

function tablePath(url) {
  return new URL(url).pathname;
}

export default function SeoSiteAudit({ pages, groups, crawl, onStart, onCancel, report, onOpenPage }) {
  const [scope, setScope] = useState('');
  const [inspectUrl, setInspectUrl] = useState('');
  const active = Boolean(crawl?.queue.length);
  const targets = scope ? (groups.find(({ label }) => label === scope)?.pages || []).filter(({ status }) => status === 'published') : pages;
  const failures = useMemo(() => Object.entries(crawl?.outcomes || {}).filter(([, item]) => item.error), [crawl]);
  const pageResults = report?.audit.pageResults;
  const orphanUrls = new Set(report?.orphans.map(({ url }) => url));
  const equityByPage = new Map(report?.equity.map((detail) => [detail.url, detail]));
  const inspected = report?.graph.nodes.get(inspectUrl);

  function exportReport() {
    const { audit, graph, equity, orphans, suggestions } = report;
    downloadSeoFile('power-seo-site-audit.json', JSON.stringify({ audit, links: [...graph.nodes.values()], equity, orphans, suggestions, failures }, null, 2), 'application/json');
  }

  function exportImages() {
    const eligible = new Set(pages.filter(({ excludeFromSitemap }) => !excludeFromSitemap).map(({ path }) => path));
    const pagesWithImages = report.completed.filter(({ url, canonical, images, robots }) => (
      images.length && eligible.has(tablePath(url)) && !robots?.includes('noindex') && (!canonical || canonical === url)
    ))
      .map(({ url, images }) => ({ pageUrl: url, images }));
    downloadSeoFile('power-seo-image-sitemap.xml', generateImageSitemap(pagesWithImages), 'application/xml');
  }

  return (
    <div className="space-y-4">
      <section className={`${CARD} space-y-4 p-4 sm:p-5`}>
        <div className="seo-section-header">
          <div className="seo-section-label"><span className="seo-section-icon"><ScanSearch aria-hidden="true" /></span><div><h2 className="seo-section-title">Site-wide audit</h2><p className="seo-muted mt-0.5 text-xs">Scan published pages and inspect the links between them.</p></div></div>
          {active ? <button type="button" className={BUTTON} onClick={onCancel}><Square aria-hidden="true" className="size-4" /> Stop scan</button>
            : <button type="button" className={PRIMARY} onClick={() => onStart(targets)} disabled={!targets.length || crawl?.starting}><Play aria-hidden="true" className="size-4" />{crawl?.starting ? 'Preparing scan…' : 'Scan published pages'}</button>}
        </div>
        <div className="seo-subtle seo-divider flex flex-wrap items-end justify-between gap-3 rounded-xl border p-3.5 sm:px-4">
          <label className="block w-full max-w-sm text-sm font-semibold">Pages to scan
            <select className={INPUT} value={scope} disabled={active || crawl?.starting} onChange={(event) => setScope(event.target.value)}>
              <option value="">All published pages</option>
              {groups.filter((group) => group.pages.some(({ status }) => status === 'published')).map(({ label }) => <option key={label} value={label}>{label}</option>)}
            </select>
          </label>
          {!crawl?.total && <p className="seo-muted text-sm">{targets.length} {targets.length === 1 ? 'page' : 'pages'} in scope</p>}
          {Boolean(crawl?.total) && (
            <div className="w-full max-w-sm space-y-2">
              <p role="status" className="seo-muted text-xs font-semibold">{Object.keys(crawl.outcomes).length} of {crawl.total} pages checked{crawl.cancelled ? ' (scan stopped)' : ''}{crawl.skipped ? ` · ${crawl.skipped} redirect sources skipped` : ''}</p>
              <progress className="block h-2 w-full accent-[var(--seo-accent)]" aria-label="Scan progress" value={Object.keys(crawl.outcomes).length} max={crawl.total} />
            </div>
          )}
        </div>
        {crawl?.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{crawl.error}</p>}
        {!active && report && (
          <>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                ['Technical score', `${report.audit.score}/100`, Gauge], ['Pages analyzed', report.audit.totalPages, Files], ['Orphan candidates', report.orphans.length, Unlink],
              ].map(([label, value, Icon]) => <div key={label} className="seo-divider flex items-center gap-3 rounded-xl border p-3"><span className="seo-section-icon"><Icon aria-hidden="true" /></span><div><p className="seo-muted text-xs">{label}</p><p className="text-xl font-extrabold tabular-nums">{value}</p></div></div>)}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BUTTON} onClick={exportReport}><Download aria-hidden="true" className="size-4" /> Export audit</button>
              <button type="button" className={BUTTON} onClick={exportImages}><Download aria-hidden="true" className="size-4" /> Export image sitemap</button>
            </div>
            {report.audit.topIssues.length > 0 && (
              <details open className="rounded-xl border border-slate-200 p-3 text-sm dark:border-zinc-700">
                <summary className="cursor-pointer font-bold">Recurring issues</summary>
                <ul className="mt-2 space-y-1.5 text-xs">{report.audit.topIssues.map(({ id, title, description }) => <li key={id}><strong>{title}</strong> · {description}</li>)}</ul>
              </details>
            )}
            <div className="seo-divider overflow-x-auto rounded-xl border">
              <table className="seo-data-table w-full text-left text-sm">
                <thead className="text-xs text-slate-600 dark:text-zinc-400"><tr><th className="px-2 py-2">Page</th><th className="px-2 py-2">Score</th><th className="px-2 py-2">Inbound links</th><th className="px-2 py-2">Relative link equity</th><th className="px-2 py-2">Link status</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {[...pageResults].sort((left, right) => left.score - right.score).map(({ url, score }) => (
                    <tr key={url}>
                      <td className="px-2 py-2"><button type="button" onClick={() => onOpenPage(tablePath(url))} className="seo-link cursor-pointer break-all text-left font-semibold hover:underline">{tablePath(url)}</button></td>
                      <td className="px-2 py-2 tabular-nums">{score}/100</td>
                      <td className="px-2 py-2 tabular-nums"><button type="button" onClick={() => setInspectUrl(url)} aria-label={`Inspect links for ${tablePath(url)}`} aria-pressed={inspectUrl === url} className="cursor-pointer rounded px-2 py-1 hover:bg-teal-50 aria-pressed:bg-teal-50 dark:hover:bg-teal-950 dark:aria-pressed:bg-teal-950">{equityByPage.get(url)?.inboundCount ?? 0}</button></td>
                      <td className="px-2 py-2 tabular-nums">{(equityByPage.get(url)?.score ?? 0).toFixed(2)}</td><td className="px-2 py-2">{orphanUrls.has(url) ? 'Possible orphan' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {inspected && <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-zinc-700"><h3 className="break-all text-sm font-bold">Links for {tablePath(inspected.url)}</h3>
              <div className="grid gap-3 sm:grid-cols-2">{[['Incoming', inspected.inbound], ['Outgoing', inspected.outbound]].map(([label, urls]) => <div key={label} className="min-w-0 text-xs"><p className="font-semibold">{label} ({urls.length})</p>
                {urls.length > 0 && <ul className="mt-1 space-y-1 break-all">{urls.map((url) => <li key={url}><button type="button" className="cursor-pointer text-left text-teal-800 hover:underline dark:text-teal-300" onClick={() => onOpenPage(tablePath(url))}>{tablePath(url)}</button></li>)}</ul>}
              </div>)}</div>
            </div>}
            {report.suggestions.length > 0 && (
              <details className="rounded-xl border border-slate-200 p-3 text-sm dark:border-zinc-700">
                <summary className="cursor-pointer font-bold">Internal link suggestions ({report.suggestions.length})</summary>
                <ul className="mt-2 space-y-2 text-xs">{report.suggestions.map(({ from, to, anchorText }) => <li key={`${from}-${to}`} className="break-words">{tablePath(from)} → {tablePath(to)} · <strong>{anchorText}</strong></li>)}</ul>
              </details>
            )}
          </>
        )}
        {failures.length > 0 && <details className="text-sm text-amber-900 dark:text-amber-300"><summary className="cursor-pointer font-semibold">Unavailable pages ({failures.length})</summary><ul className="mt-2 space-y-1">{failures.map(([path, outcome]) => <li key={path}>{path} · {outcome.error}</li>)}</ul></details>}
      </section>
    </div>
  );
}
