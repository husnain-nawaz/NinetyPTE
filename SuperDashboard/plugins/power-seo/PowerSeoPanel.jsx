import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, SearchCheck } from 'lucide-react';
import { getLandingPagePath } from '../../../backend/shared/cmsPages.js';
import { getPublicPagePath, PUBLIC_PAGE_GROUPS } from '../../../backend/shared/publicPages.js';
import usePublishedPuckPages from '../puck/usePublishedPuckPages';
import analyzePublicPage from './analyzePublicPage';
import { SEO_PREVIEW_PARAM } from './auditPreview';

const FIELD_CLASS = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950';
const CHECK_LABELS = { good: 'Passed', ok: 'Review', poor: 'Needs work' };
const CHECK_COLORS = {
  good: 'text-emerald-700 dark:text-emerald-400',
  ok: 'text-amber-700 dark:text-amber-400',
  poor: 'text-rose-700 dark:text-rose-400',
};

function CheckList({ checks }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
      {checks.map(({ id, title, description, status }) => (
        <li key={id} className="space-y-1 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{title}</span>
            <span className={`text-xs font-bold ${CHECK_COLORS[status]}`}>{CHECK_LABELS[status]}</span>
          </div>
          <p className="text-slate-600 dark:text-zinc-400">{description}</p>
        </li>
      ))}
    </ul>
  );
}

function AuditReport({ request, report }) {
  const issues = report.results.filter(({ status }) => status !== 'good')
    .sort((left, right) => Number(right.status === 'poor') - Number(left.status === 'poor'));
  const passed = report.results.filter(({ status }) => status === 'good');

  return (
    <section aria-labelledby="seo-report-heading" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="seo-report-heading" className="font-bold">SEO audit results</h2>
          <a href={request.path} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 break-all font-mono text-sm underline">
            {request.path} <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
          </a>
        </div>
        <p className="text-sm font-semibold" aria-label={`SEO score ${report.score} out of 100`}>
          SEO score <span className="ml-1 text-xl font-extrabold tabular-nums">{report.score}</span><span className="text-slate-500 dark:text-zinc-400">/100</span>
        </p>
      </div>

      <dl className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-zinc-950">
        <div><dt className="font-semibold">Page title</dt><dd>{report.title || 'Missing'}</dd></div>
        <div><dt className="font-semibold">Meta description</dt><dd>{report.metaDescription || 'Missing'}</dd></div>
        {request.keyphrase && <div><dt className="font-semibold">Focus keyphrase</dt><dd>{request.keyphrase}</dd></div>}
      </dl>

      <div>
        <h3 className="text-sm font-bold">Suggested improvements ({issues.length})</h3>
        {issues.length > 0 ? <CheckList checks={issues} /> : <p className="mt-2 text-sm">All applicable checks passed.</p>}
      </div>

      {passed.length > 0 && (
        <details className="border-t border-slate-100 pt-3 dark:border-zinc-800">
          <summary className="cursor-pointer text-sm font-bold">Passed checks ({passed.length})</summary>
          <CheckList checks={passed} />
        </details>
      )}
    </section>
  );
}

function AuditRun({ request }) {
  const preview = useRef(null);
  const [result, setResult] = useState(null);
  const { path, keyphrase } = request;

  useEffect(() => {
    const complete = (outcome) => {
      clearInterval(poll);
      clearTimeout(timeout);
      setResult(outcome);
    };

    const poll = setInterval(() => {
      const pageDocument = preview.current?.contentDocument;
      const main = pageDocument?.querySelector('#root main');
      const state = main?.querySelector('[data-power-seo-page]')?.dataset.powerSeoPage;
      if (!state) return;

      if (state === 'unavailable' || pageDocument.location.pathname !== path) {
        complete({ error: 'The page preview could not be loaded completely. Run the audit again.' });
        return;
      }

      try {
        complete({ report: analyzePublicPage(pageDocument, main, path, keyphrase) });
      } catch {
        complete({ error: 'The page could not be analyzed. Run the audit again.' });
      }
    }, 150);

    const timeout = setTimeout(() => complete({ error: 'The page preview timed out. Run the audit again.' }), 15000);
    return () => {
      clearInterval(poll);
      clearTimeout(timeout);
    };
  }, [keyphrase, path]);

  if (result?.error) return <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{result.error}</p>;
  if (result?.report) return <AuditReport request={request} report={result.report} />;

  return (
    <>
      <p role="status" className="text-sm">Analyzing {path}…</p>
      <iframe ref={preview} title="Public page for SEO audit" src={`${path}?${SEO_PREVIEW_PARAM}=1`} hidden />
    </>
  );
}

export default function PowerSeoPanel() {
  const [path, setPath] = useState('/');
  const [keyphrase, setKeyphrase] = useState('');
  const [request, setRequest] = useState(null);
  const { pages, pending, error, refresh } = usePublishedPuckPages();
  const landingPages = pages.filter(({ path: pagePath }) => getLandingPagePath(pagePath));

  function runAudit(event) {
    event.preventDefault();
    const pagePath = getPublicPagePath(path) ?? landingPages.find((page) => page.path === path)?.path;
    if (pagePath) setRequest((previous) => ({ id: (previous?.id ?? 0) + 1, path: pagePath, keyphrase: keyphrase.trim() }));
  }

  return (
    <section aria-labelledby="power-seo-heading" className="space-y-5">
      <h1 id="power-seo-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Power SEO</h1>

      <form onSubmit={runAudit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <label className="min-w-0 text-sm font-semibold">
            Public page
            <select value={path} onChange={(event) => setPath(event.target.value)} className={FIELD_CLASS}>
              {PUBLIC_PAGE_GROUPS.map(({ label, pages: groupPages }) => (
                <optgroup key={label} label={label}>
                  {groupPages.flatMap(([title, url, coreUrl]) => [
                    <option key={url} value={url}>{title}</option>,
                    coreUrl && <option key={coreUrl} value={coreUrl}>PTE Core {title}</option>,
                  ])}
                </optgroup>
              ))}
              {landingPages.length > 0 && (
                <optgroup label="Published landing pages">
                  {landingPages.map(({ path: pagePath, pageTitle }) => <option key={pagePath} value={pagePath}>{pageTitle || pagePath}</option>)}
                </optgroup>
              )}
            </select>
          </label>
          <label className="min-w-0 text-sm font-semibold">
            Focus keyphrase <span className="font-normal text-slate-500 dark:text-zinc-400">(optional)</span>
            <input value={keyphrase} onChange={(event) => setKeyphrase(event.target.value)} maxLength={160} className={FIELD_CLASS} />
          </label>
          <button type="submit" className="inline-flex min-h-9 w-fit cursor-pointer items-center gap-2 rounded-lg bg-cyan-700 px-3 py-2 text-sm font-bold text-white hover:bg-cyan-800">
            <SearchCheck aria-hidden="true" className="size-4" />
            Run audit
          </button>
        </div>
        {pending && <p role="status" className="text-xs">Loading published landing pages…</p>}
        {!pending && error && (
          <p role="alert" className="text-xs">
            Published landing pages could not be listed.{' '}
            <button type="button" className="cursor-pointer font-semibold underline" onClick={refresh}>Retry</button>
          </p>
        )}
      </form>

      {request && <AuditRun key={request.id} request={request} />}
    </section>
  );
}
