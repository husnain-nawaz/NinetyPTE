import { useEffect, useRef, useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { ArrowUpRight, FileCode2, GitBranch, ListTree, Plus, Save, Trash2 } from 'lucide-react';
import { validateSitemapUrl } from '@power-seo/sitemap';
import { SEO_REDIRECT_CODES, SEO_REDIRECT_LIMIT, normalizeSeoRedirects } from '../../../backend/shared/seoRedirects.js';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';
import { fetchSeoRedirects, saveSeoRedirects } from '../puck/puckPageApi';
import { BUTTON, CARD, INPUT, MUTED, PRIMARY } from './seoStyles';

const FILES = [
  { href: '/sitemap.xml', title: 'XML sitemap', Icon: ListTree, description: 'Published canonical URLs with indexing enabled. Page exclusions and redirects are applied automatically.' },
  { href: '/robots.txt', title: 'Robots.txt', Icon: FileCode2, description: 'The site-wide instructions for crawlers and the location of your XML sitemap.' },
];

export default function SeoSiteTools({ groups, onDirty }) {
  const [result, setResult] = useState(null);
  const [rules, setRules] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [sitemap, setSitemap] = useState(null);
  const sitemapRequest = useRef(null);
  const destinations = groups.map(({ label, pages }) => ({ label, pages: pages.filter(({ status }) => status === 'published') }));
  const publishedPaths = new Set(destinations.flatMap(({ pages }) => pages.map(({ path }) => path)));

  useEffect(() => {
    const controller = new AbortController();
    fetchSeoRedirects(controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setResult(data);
      setRules(data.rules.map((rule) => ({ ...rule, id: rule.from })));
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error: error.message });
    });
    return () => controller.abort();
  }, [attempt]);

  const changed = Boolean(result?.canEdit && JSON.stringify(rules.map(({ id: _id, ...rule }) => rule)) !== JSON.stringify(result.rules));
  useEffect(() => onDirty(changed || pending), [changed, onDirty, pending]);
  useEffect(() => () => sitemapRequest.current?.abort(), []);

  function updateRule(id, patch) {
    setRules((current) => current.map((rule) => rule.id === id ? { ...rule, ...patch } : rule));
    setFeedback(null);
  }

  function reload() {
    if (changed && !window.confirm('Reload redirects and discard your unsaved changes?')) return;
    setResult(null);
    setFeedback(null);
    setAttempt((value) => value + 1);
  }

  async function checkSitemap() {
    sitemapRequest.current?.abort();
    const controller = new AbortController();
    sitemapRequest.current = controller;
    setSitemap({ pending: true });
    try {
      const response = await fetchWithServiceRetry('/sitemap.xml', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error(`Sitemap returned HTTP ${response.status}.`);
      const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
      if (xml.documentElement.localName !== 'urlset') throw new Error('The response is not a sitemap URL set.');
      const urls = [...xml.getElementsByTagName('url')];
      const issues = urls.flatMap((entry) => {
        const loc = entry.querySelector('loc')?.textContent || '';
        const lastmod = entry.querySelector('lastmod')?.textContent;
        return validateSitemapUrl({ loc, lastmod }).errors.map((message) => `${loc || '(missing URL)'} · ${message}`);
      });
      if (!controller.signal.aborted) setSitemap({ count: urls.length, issues });
    } catch (failure) {
      if (!controller.signal.aborted) setSitemap({ error: failure.message });
    }
  }

  async function save(event) {
    event.preventDefault();
    if (!result?.canEdit || !changed || pending) return;
    const normalized = normalizeSeoRedirects(rules);
    if (!normalized) {
      setFeedback({ error: 'Use distinct public paths and select a direct, published destination for each redirect. Select 410 Gone for a removed page.' });
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      const next = await saveSeoRedirects(normalized, result.revision);
      setResult(next);
      setRules(next.rules.map((rule) => ({ ...rule, id: rule.from })));
      setFeedback({ saved: 'Redirects saved.' });
    } catch (error) {
      setFeedback({ error: error.message, conflict: error.status === 409 });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {FILES.map(({ href, title, Icon, description }) => (
          <section key={href} className={`${CARD} flex flex-col items-start gap-3 p-4 sm:p-5`}>
            <div className="seo-section-label"><span className="seo-section-icon"><Icon aria-hidden="true" /></span><div><h2 className="seo-section-title">{title}</h2><p className="seo-muted mt-0.5 font-mono text-xs">{href}</p></div></div>
            <p className={`${MUTED} flex-1`}>{description}</p>
            <div className="flex flex-wrap gap-2">
              <a href={href} target="_blank" rel="noreferrer" className={BUTTON}>Open {title}<ArrowUpRight aria-hidden="true" className="size-4" /></a>
              {href === '/sitemap.xml' && <button type="button" className={BUTTON} disabled={sitemap?.pending} onClick={checkSitemap}>{sitemap?.pending ? 'Checking…' : 'Validate URLs'}</button>}
            </div>
            {href === '/sitemap.xml' && sitemap?.error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{sitemap.error}</p>}
            {href === '/sitemap.xml' && sitemap?.issues && (
              <div className="min-w-0 text-xs"><p role="status">{sitemap.count} URLs checked · {sitemap.issues.length} validation errors</p>
                {sitemap.issues.length > 0 && <ul className="mt-1 list-disc break-all pl-4">{sitemap.issues.slice(0, 12).map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
              </div>
            )}
          </section>
        ))}
      </div>
      <form className={`${CARD} space-y-4 p-4 sm:p-5`} onSubmit={save}>
        <div className="seo-section-header">
          <div className="seo-section-label"><span className="seo-section-icon"><GitBranch aria-hidden="true" /></span><div><h2 className="seo-section-title">URL redirects</h2>
            <p className="seo-muted mt-0.5 text-xs">Send an old landing page, blog post, or website URL to a published page.</p></div></div>
          {result?.canEdit && <button type="button" disabled={pending || rules.length >= SEO_REDIRECT_LIMIT} className={BUTTON}
            onClick={() => {
              setRules((current) => [...current, { id: crypto.randomUUID(), from: '', to: '', status: 301 }]);
              setFeedback(null);
            }}><Plus aria-hidden="true" className="size-4" /> Add redirect</button>}
        </div>
        {!result && <CyanBarsLoader compact label="Loading redirects" />}
        {result?.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{result.error} <button type="button" className="cursor-pointer font-semibold underline" onClick={reload}>Retry</button></p>}
        {result?.rules && rules.length === 0 && <p className="seo-subtle seo-divider seo-muted rounded-xl border border-dashed p-4 text-center text-sm">No redirects configured.</p>}
        {rules.length > 0 && (
          <ul className="space-y-2">
            {rules.map(({ id, from, to, status }, index) => (
              <li key={id} className="seo-subtle seo-divider grid items-end gap-2 rounded-xl border p-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_9rem_auto]">
                <label className="text-xs font-semibold">Source path<input required disabled={!result.canEdit || pending} maxLength={191} className={INPUT} value={from} placeholder="/landing/old-page" onChange={(event) => updateRule(id, { from: event.target.value })} /></label>
                <label className="text-xs font-semibold">Destination<select required={status !== 410} disabled={!result.canEdit || pending || status === 410} className={INPUT} value={status === 410 ? '' : to} onChange={(event) => updateRule(id, { to: event.target.value })}>
                  <option value="">Choose a published page</option>
                  {to && !publishedPaths.has(to) && <option value={to}>{to} (unavailable)</option>}
                  {destinations.filter(({ pages }) => pages.length).map(({ label, pages }) => <optgroup key={label} label={label}>{pages.map(({ path, title }) => <option key={path} value={path}>{title}</option>)}</optgroup>)}
                </select></label>
                <label className="text-xs font-semibold">HTTP status<select disabled={!result.canEdit || pending} className={INPUT} value={status} onChange={(event) => updateRule(id, { status: Number(event.target.value) })}>
                  {Object.entries(SEO_REDIRECT_CODES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select></label>
                {result.canEdit && <button type="button" disabled={pending} aria-label={`Remove redirect ${index + 1}`} className={`${BUTTON} justify-self-start lg:self-end`} onClick={() => { setRules((current) => current.filter((rule) => rule.id !== id)); setFeedback(null); }}><Trash2 aria-hidden="true" className="size-4" /></button>}
              </li>
            ))}
          </ul>
        )}
        {result?.canEdit && <button type="submit" disabled={!changed || pending} className={PRIMARY}><Save aria-hidden="true" className="size-4" />{pending ? 'Saving…' : 'Save redirects'}</button>}
        {feedback?.saved && <p role="status" className="text-sm font-semibold text-teal-800 dark:text-teal-300">{feedback.saved}</p>}
        {feedback?.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{feedback.error} {feedback.conflict && <button type="button" className="cursor-pointer font-semibold underline" onClick={reload}>Reload redirects</button>}</p>}
      </form>
    </div>
  );
}
