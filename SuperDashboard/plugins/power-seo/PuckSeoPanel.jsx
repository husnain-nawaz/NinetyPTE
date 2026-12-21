import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.browser';
import { usePuck } from '@puckeditor/core';
import { normalizePageSeo, resolvePageHead, SEO_LIMITS } from '../../../backend/shared/pageSeo.js';
import { getBlogPageSeo } from '../../../backend/shared/blogPages.js';
import { getBlogPagePath, getLandingPageSeo, getManagedPermalink, LANDING_NAME_MAX_LENGTH } from '../../../backend/shared/cmsPages.js';
import PermalinkField from '../puck/PermalinkField';
import PuckPageContent from '../puck/PuckPageContent';
import { analyzePageContent, contentAnalysisSettings } from './analyzePublicPage';
import BrowserTabPreview from './BrowserTabPreview';
import PublicPagePreview from './PublicPagePreview';

const FIELD_CLASS = 'w-full rounded-md border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] px-2.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[var(--puck-color-focus-ring)]';
const STATUS_COLORS = { good: 'text-emerald-700 dark:text-emerald-300', ok: 'text-amber-700 dark:text-amber-300', poor: 'text-rose-700 dark:text-rose-300' };
const STATUS_LABELS = { good: 'Passed', ok: 'Review', poor: 'Needs work' };

function SeoField({ name, label, seo, onChange, multiline = false, invalid = false, placeholder }) {
  const Input = multiline ? 'textarea' : 'input';
  const value = seo[name] || '';
  return (
    <label className="block space-y-1 text-xs font-semibold">
      <span className="flex justify-between gap-2">{label}
        {(name === 'title' || name === 'description') && <span className="font-normal tabular-nums text-slate-600">{value.length}</span>}
      </span>
      <Input
        className={FIELD_CLASS}
        rows={multiline ? 3 : undefined}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        maxLength={SEO_LIMITS[name]}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
      />
      {invalid && <span className="block text-rose-700 dark:text-rose-300">Enter a site path or a full HTTPS URL.</span>}
    </label>
  );
}

function SeoChecks({ report, contentState }) {
  const checks = report.results.filter(({ status }) => status === 'poor' || status === 'ok')
    .sort((left, right) => Number(right.status === 'poor') - Number(left.status === 'poor'));
  return (
    <section aria-label="Draft SEO analysis" className="space-y-2 border-t border-slate-200 pt-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold">SEO checks</h2>
        <p aria-label={`SEO score ${report.score} out of 100`} className="text-sm font-bold tabular-nums">{report.score}/100</p>
      </div>
      {contentState === 'loading' && <p role="status" className="sr-only">Loading built-in page content…</p>}
      {contentState === 'failed' && <p role="status" className="text-xs text-slate-600">Built-in page content is unavailable. Content checks cover the Puck draft.</p>}
      <details className="text-xs"><summary className="cursor-pointer font-semibold">Checks to review ({checks.length})</summary>
        <ul className="divide-y divide-slate-100">
        {checks.map(({ id, title, description, status }) => (
          <li key={id} className="space-y-0.5 py-2 text-xs">
            <div className="flex justify-between gap-2 font-semibold">
              <span>{title}</span>
              <span className={`shrink-0 ${STATUS_COLORS[status]}`}>{STATUS_LABELS[status]}</span>
            </div>
            <p className="text-slate-600">{description}</p>
          </li>
        ))}
        </ul>
      </details>
    </section>
  );
}

export default function PuckSeoPanel({ path, standalone, canEditPermalink, published }) {
  const { appState, dispatch } = usePuck();
  const data = appState.data;
  const props = data.root?.props || {};
  const seo = props.seo || {};
  const blog = Boolean(getBlogPagePath(path));
  const slug = props.permalinkSlug ?? path.split('/').at(-1);
  const previewPath = canEditPermalink ? getManagedPermalink(path, slug) || path : path;
  const origin = window.location.origin;
  const [baseContent, setBaseContent] = useState(standalone ? { html: '' } : null);
  const handleBaseContent = useCallback((_document, main) => {
    const page = main.cloneNode(true);
    page.querySelectorAll('[data-puck-content], [data-power-seo-page], script, style, template').forEach((element) => element.remove());
    setBaseContent({ html: page.innerHTML });
  }, []);
  const handleUnavailable = useCallback(() => setBaseContent({ html: '', failed: true }), []);

  const { content, zones } = useDeferredValue(data);
  const draftHtml = useMemo(() => {
    if (!content.length) return '';
    const page = <PuckPageContent data={{ root: { props: {} }, content, zones }} />;
    try {
      return renderToStaticMarkup(page);
    } catch {
      return null;
    }
  }, [content, zones]);

  const invalidCanonical = normalizePageSeo({ canonicalUrl: seo.canonicalUrl }) === null;
  const invalidImage = normalizePageSeo({ socialImage: seo.socialImage }) === null;
  const previewSeo = normalizePageSeo({
    ...seo,
    canonicalUrl: invalidCanonical ? '' : seo.canonicalUrl,
    socialImage: invalidImage ? '' : seo.socialImage,
  }) || {};
  if (previewSeo.canonicalUrl === path) previewSeo.canonicalUrl = previewPath;
  const previewData = { root: { props: { ...props, seo: previewSeo } } };
  const metadata = blog ? getBlogPageSeo(path, previewData) : standalone ? getLandingPageSeo(previewData) : previewSeo;
  const head = resolvePageHead({ path: previewPath, origin, seo: metadata });
  const report = useMemo(() => draftHtml === null ? null : analyzePageContent({
    title: head.title,
    metaDescription: head.description,
    canonicalUrl: invalidCanonical ? undefined : head.canonicalUrl,
    focusKeyphrase: previewSeo.focusKeyphrase,
    content: baseContent || draftHtml ? (baseContent?.html || '') + draftHtml : undefined,
    siteUrl: origin,
    slug: previewPath,
    ...contentAnalysisSettings(previewSeo.analysis),
  }), [head.title, head.description, previewSeo.focusKeyphrase, previewSeo.analysis, invalidCanonical, head.canonicalUrl, baseContent, draftHtml, origin, previewPath]);

  function updateProps(change) {
    dispatch({
      type: 'setData',
      data: (previous) => ({
        root: {
          ...previous.root,
          props: { ...previous.root?.props, ...change(previous.root?.props) },
        },
      }),
    });
  }

  function updateSeo(field, value) {
    updateProps((previous) => ({ seo: { ...previous?.seo, [field]: value } }));
  }

  return (
    <div className="space-y-4 p-3 text-slate-900">
      {!baseContent && <PublicPagePreview path={path} onReady={handleBaseContent} onError={handleUnavailable} />}

      <section aria-label="Page settings" className="space-y-3 rounded-lg border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] p-3">
        <h2 className="text-sm font-bold">{blog ? 'Post settings' : 'Page settings'}</h2>
        <label className="block space-y-1 text-sm font-semibold">
          <span>{blog ? 'Post title' : 'Page name'}</span>
          <input className={FIELD_CLASS} maxLength={LANDING_NAME_MAX_LENGTH} value={props.pageTitle || ''}
            onChange={(event) => updateProps(() => ({ pageTitle: event.target.value }))} />
        </label>
        <PermalinkField path={path} slug={slug} editable={canEditPermalink} published={published}
          onChange={(value) => updateProps(() => ({ permalinkSlug: value }))} />
      </section>

      <div className="space-y-3">
        <SeoField name="title" label="Browser tab and search title" seo={seo} onChange={updateSeo} placeholder={head.title} />
        <SeoField name="description" label="Meta description" seo={seo} onChange={updateSeo} placeholder={head.description} multiline />
        <BrowserTabPreview title={head.title} description={head.description} />
      </div>

      <section aria-label="Search preview" className="space-y-1 rounded-lg border border-[var(--puck-color-border)] bg-[var(--puck-color-surface-muted)] p-3">
        <h2 className="text-xs font-bold text-slate-700">Search preview</h2>
        <p className="truncate text-xs text-slate-600" title={head.canonicalUrl}>{head.canonicalUrl}</p>
        <p className="line-clamp-2 break-words text-sm font-semibold text-blue-800">{head.title}</p>
        <p className="line-clamp-3 break-words text-xs text-slate-700">{head.description}</p>
        {seo.noIndex && <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Search indexing is disabled for this page.</p>}
      </section>

      <div className="space-y-3">
        <SeoField name="focusKeyphrase" label="Focus keyphrase" seo={seo} onChange={updateSeo} />
      </div>

      <details className="space-y-2 rounded-lg border border-slate-200 p-2.5">
        <summary className="cursor-pointer text-xs font-bold">Indexing and social sharing</summary>
        <SeoField name="canonicalUrl" label="Canonical URL" seo={seo} onChange={updateSeo} invalid={invalidCanonical} placeholder={`${origin}${previewPath}`} />
        <label className="flex items-start gap-2 text-xs font-semibold">
          <input type="checkbox" checked={Boolean(seo.noIndex)} onChange={(event) => updateSeo('noIndex', event.target.checked)} className="mt-0.5" />
          Prevent search indexing
        </label>
        <SeoField name="socialTitle" label="Social title" seo={seo} onChange={updateSeo} placeholder={head.title} />
        <SeoField name="socialDescription" label="Social description" seo={seo} onChange={updateSeo} placeholder={head.description} multiline />
        <SeoField name="socialImage" label="Social image URL" seo={seo} onChange={updateSeo} invalid={invalidImage} placeholder="/images/example.jpg" />
      </details>

      {report ? (
        <SeoChecks report={report} contentState={!baseContent ? 'loading' : baseContent.failed ? 'failed' : 'ready'} />
      ) : <p role="alert" className="text-xs text-rose-700">The draft could not be analyzed.</p>}
    </div>
  );
}
