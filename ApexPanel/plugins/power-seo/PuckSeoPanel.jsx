import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { renderToStaticMarkup } from 'react-dom/server.browser';
import { usePuck } from '@puckeditor/core';
import { Archive, Eye, FolderOpen, Globe2, History, PanelTop, Search, Share2 } from 'lucide-react';
import { focusKeywordPatch, resolvePageHead, SEO_LIMITS } from '../../../backend/shared/pageSeo.js';
import { getBlogPageSeo } from '../../../backend/shared/blogPages.js';
import { getBlogPagePath, getLandingPageSeo, getManagedPermalink, LANDING_NAME_MAX_LENGTH } from '../../../backend/shared/cmsPages.js';
import { usePortal } from '../../../PTEDashboard/shared/portalContext';
import AccountConfirmationDialog from '../../components/AccountConfirmationDialog';
import PermalinkField from '../puck/PermalinkField';
import PuckPageContent from '../puck/PuckPageContent';
import { analyzePageContent, contentAnalysisSettings, focusKeywordAnalysis } from './analyzePublicPage';
import FocusKeywordsField from './FocusKeywordsField';
import PublicPagePreview from './PublicPagePreview';
import { prepareSeo } from './seoDraft';
import { SeoPreviewDialog } from './SeoPreview';

const FIELD_CLASS = 'w-full rounded-md border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] px-2.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[var(--puck-color-focus-ring)]';
const BUTTON_CLASS = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] px-2 py-1.5 text-xs font-semibold hover:bg-[var(--puck-color-interactive-neutral-hover)] disabled:cursor-default disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--puck-color-focus-ring)]';
const PREVIEWS = [
  { mode: 'search', label: 'Search result', Icon: Search },
  { mode: 'browser', label: 'Browser tab', Icon: PanelTop },
  { mode: 'social', label: 'Social card', Icon: Share2 },
  { mode: 'page', label: 'Page layout', Icon: Globe2 },
];
const EMPTY_SEO = {};
const SeoImagePicker = lazy(() => import('./SeoImagePicker'));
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

function SeoImageField({ name, label, placeholder, seo, onChange, invalid, onChoose, onPreview }) {
  return (
    <div className="space-y-1.5">
      <SeoField name={name} label={label} placeholder={placeholder} seo={seo} onChange={onChange} invalid={invalid} />
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={onChoose} aria-haspopup="dialog" className={BUTTON_CLASS}>
          <FolderOpen aria-hidden="true" className="size-3.5" /> Choose image
        </button>
        <button type="button" onClick={onPreview} aria-haspopup="dialog" disabled={invalid} className={BUTTON_CLASS}>
          <Eye aria-hidden="true" className="size-3.5" /> Preview image
        </button>
      </div>
    </div>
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
      {contentState === 'loading' && <CyanBarsLoader compact label="Loading built-in page content" />}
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

export default function PuckSeoPanel({ path, standalone, canEditPermalink, published, hasRoomForFields, busy, pendingDraft, onDraftRestored, onOpenRecycleBin }) {
  const { appState, dispatch } = usePuck();
  const { portalDarkMode } = usePortal();
  const data = appState.data;
  const props = data.root?.props || {};
  const seo = props.seo || EMPTY_SEO;
  const blog = Boolean(getBlogPagePath(path));
  const slug = props.permalinkSlug ?? path.split('/').at(-1);
  const previewPath = canEditPermalink ? getManagedPermalink(path, slug) || path : path;
  const origin = window.location.origin;
  const [previewRequest, setPreviewRequest] = useState(null);
  const [imageField, setImageField] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [baseContent, setBaseContent] = useState(standalone ? { html: '' } : null);
  const handleBaseContent = useCallback((_document, main) => {
    const page = main.cloneNode(true);
    page.querySelectorAll('[data-puck-content], [data-power-seo-page], script, style, template').forEach((element) => element.remove());
    setBaseContent({ html: page.innerHTML });
  }, []);
  const handleUnavailable = useCallback(() => setBaseContent({ html: '', failed: true }), []);
  const pageSettingsOpen = appState.ui.leftSideBarVisible && appState.ui.plugin?.current === 'seo';

  useEffect(() => {
    if (pageSettingsOpen && hasRoomForFields()) dispatch({ type: 'setUi', ui: { rightSideBarVisible: true } });
  }, [dispatch, hasRoomForFields, pageSettingsOpen]);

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

  const { preview, invalid } = useMemo(() => prepareSeo(seo), [seo]);
  const keywordSettings = useMemo(() => focusKeywordAnalysis(preview), [preview]);
  const invalidCanonical = invalid.has('canonicalUrl');
  const previewSeo = preview.canonicalUrl === path ? { ...preview, canonicalUrl: previewPath } : preview;
  const previewData = { root: { props: { ...props, seo: previewSeo } } };
  const metadata = blog ? getBlogPageSeo(path, previewData) : standalone ? getLandingPageSeo(previewData) : previewSeo;
  const head = resolvePageHead({ path: previewPath, origin, seo: metadata });
  const report = useMemo(() => draftHtml === null ? null : analyzePageContent({
    title: head.title,
    metaDescription: head.description,
    canonicalUrl: invalidCanonical ? undefined : head.canonicalUrl,
    ...keywordSettings,
    content: baseContent || draftHtml ? (baseContent?.html || '') + draftHtml : undefined,
    siteUrl: origin,
    slug: previewPath,
    ...contentAnalysisSettings(previewSeo.analysis),
  }), [head.title, head.description, keywordSettings, previewSeo.analysis, invalidCanonical, head.canonicalUrl, baseContent, draftHtml, origin, previewPath]);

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

  function restoreDraft() {
    if (busy || !pendingDraft) return;
    setConfirmRestore(false);
    dispatch({ type: 'setUi', ui: { itemSelector: null } });
    dispatch({ type: 'setData', data: () => ({ ...pendingDraft, zones: pendingDraft.zones ?? {} }), recordHistory: true });
    onDraftRestored(pendingDraft);
  }

  return (
    <div className="space-y-4 p-3 text-[color:var(--puck-color-text)]">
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
        {(pendingDraft || onOpenRecycleBin) && <details className="border-t border-[var(--puck-color-border)] pt-2.5">
          <summary className="cursor-pointer text-xs font-semibold">Page actions</summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {onOpenRecycleBin && <button type="button" disabled={busy} onClick={onOpenRecycleBin} className={BUTTON_CLASS}>
              <Archive aria-hidden="true" className="size-3.5" /> Pages Recycle Bin
            </button>}
            {pendingDraft && <button type="button" disabled={busy} onClick={() => setConfirmRestore(true)} aria-haspopup="dialog" className={BUTTON_CLASS}>
              <History aria-hidden="true" className="size-3.5" /> Restore unsaved draft
            </button>}
          </div>
        </details>}
      </section>

      <section aria-label="SEO previews" className="space-y-2 rounded-lg border border-[var(--puck-color-border)] bg-[var(--puck-color-surface-muted)] p-2.5">
        <h2 className="text-xs font-bold">SEO previews</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {PREVIEWS.map(({ mode, label, Icon }) => (
            <button key={mode} type="button" aria-haspopup="dialog" onClick={() => setPreviewRequest({ mode })} className={BUTTON_CLASS}>
              <Icon aria-hidden="true" className="size-3.5 shrink-0" /> {label}
            </button>
          ))}
        </div>
      </section>

      <div className="space-y-3">
        <SeoField name="title" label="Browser tab and search title" seo={seo} onChange={updateSeo} placeholder={head.title} />
        <SeoField name="description" label="Meta description" seo={seo} onChange={updateSeo} placeholder={head.description} multiline />
        <FocusKeywordsField seo={seo} onChange={(keywords) => updateProps((previous) => ({
          seo: { ...previous?.seo, ...focusKeywordPatch(previous?.seo, keywords) },
        }))} />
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
        <SeoImageField name="socialImage" label="Social image URL" seo={seo} onChange={updateSeo} invalid={invalid.has('socialImage')} placeholder={head.social.image}
          onChoose={() => setImageField('socialImage')} onPreview={() => setPreviewRequest({ mode: 'image', network: 'social' })} />
        <SeoField name="socialImageAlt" label="Social image description" seo={seo} onChange={updateSeo} placeholder={head.social.alt} />
        <details className="space-y-2 rounded-lg border border-[var(--puck-color-border)] p-2">
          <summary className="cursor-pointer text-xs font-bold">X card overrides</summary>
          <SeoField name="twitterTitle" label="X title" seo={seo} onChange={updateSeo} placeholder={head.social.title} />
          <SeoField name="twitterDescription" label="X description" seo={seo} onChange={updateSeo} placeholder={head.social.description} multiline />
          <SeoImageField name="twitterImage" label="X image URL" seo={seo} onChange={updateSeo} invalid={invalid.has('twitterImage')} placeholder={head.social.image}
            onChoose={() => setImageField('twitterImage')} onPreview={() => setPreviewRequest({ mode: 'image', network: 'twitter' })} />
          <SeoField name="twitterImageAlt" label="X image description" seo={seo} onChange={updateSeo} placeholder={head.twitter.alt} />
        </details>
      </details>

      {report ? (
        <SeoChecks report={report} contentState={!baseContent ? 'loading' : baseContent.failed ? 'failed' : 'ready'} />
      ) : <p role="alert" className="text-xs text-rose-700">The draft could not be analyzed.</p>}
      {previewRequest && <SeoPreviewDialog {...previewRequest} head={head} browserUrl={new URL(previewPath, origin).href}
        page={{ path, status: published ? 'published' : 'draft', canEditContent: true }} onClose={() => setPreviewRequest(null)} />}
      {confirmRestore && pendingDraft && <AccountConfirmationDialog icon={History} title="Restore unsaved draft?" confirmLabel="Restore draft"
        description="This opens the draft saved in this browser and replaces what is currently open in the editor. Publish when you are ready to apply it to the live page."
        onCancel={() => setConfirmRestore(false)} onConfirm={restoreDraft} />}
      {imageField && <Suspense fallback={<CyanBarsLoader label="Loading File Manager" />}>
        <SeoImagePicker darkMode={portalDarkMode} onClose={() => setImageField('')} onSelect={(fileUrl) => {
          updateSeo(imageField, fileUrl);
          setImageField('');
        }} />
      </Suspense>}
    </div>
  );
}
