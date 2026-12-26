import { ApexPanelPageHeading } from '../../components/ApexPanelPagePin';
import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { ArrowUpRight, ChartNoAxesCombined, Check, FileText, Monitor, ScanSearch, Save, SearchCheck, Settings2, SquarePen } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { getLegacyBlogPost } from '../../../backend/shared/blogPages.js';
import { getBlogPagePath, getLandingPagePath, getManagedPermalink, getManagedPuckPagePath, getPublicCmsPagePath } from '../../../backend/shared/cmsPages.js';
import { canEditDashboardPage, hasDashboardPermission } from '../../../backend/shared/dashboardPermissions.js';
import { resolvePageHead } from '../../../backend/shared/pageSeo.js';
import { PUBLIC_PAGE_GROUPS } from '../../../backend/shared/publicPages.js';
import { notify } from '../../../frontend/src/notifications';
import { fetchPageSeo, fetchSeoRedirects, savePageSeo } from '../puck/puckPageApi';
import { moveLocalPuckDraft } from '../puck/puckDraftStorage';
import { puckEditorSearch } from '../puck/puckEditorRoute';
import usePublishedPuckPages from '../puck/usePublishedPuckPages';
import { analyzePageContent, contentAnalysisSettings, focusKeywordAnalysis } from './analyzePublicPage';
import PageAuditRunner from './PageAuditRunner';
import SeoAudit, { SeoHealth } from './SeoAudit';
import SeoFields from './SeoFields';
import SeoPagePicker from './SeoPagePicker';
import { prepareSeo } from './seoDraft';
import { buildSiteReport, inspectPage } from './seoInspection';
import SeoPreview from './SeoPreview';
import SeoSiteAudit, { SeoAuditFrames } from './SeoSiteAudit';
import SeoSiteTools from './SeoSiteTools';
import { BUTTON, CARD, PRIMARY, TAB } from './seoStyles';
import './powerSeo.css';

const PUBLIC_GROUPS = PUBLIC_PAGE_GROUPS.map(({ label, pages }) => ({
  label,
  pages: pages.flatMap(([title, path, core]) => [
    { title, path, status: 'published' },
    ...(core ? [{ title: `PTE Core ${title}`, path: core, status: 'published' }] : []),
  ]),
}));
const WORKSPACE_VIEWS = [
  ['pages', 'Pages', FileText], ['audit', 'Site audit', ScanSearch],
  ['performance', 'Performance', ChartNoAxesCombined], ['tools', 'Site tools', Settings2],
];
const SeoImagePicker = lazy(() => import('./SeoImagePicker'));
const SeoAssistant = lazy(() => import('./SeoAssistant'));
const SeoSearchPerformance = lazy(() => import('./SeoSearchPerformance'));

function listedGroup(label, pages, matches) {
  const entries = pages.filter(({ path }) => matches(path)).map(({ path, pageTitle, status, focusKeyphrase, excludeFromSitemap }) => ({ path, title: pageTitle || path, status, focusKeyphrase, excludeFromSitemap }));
  return entries.length ? [{ label, pages: entries }] : [];
}

function PageWorkspace({ selected, groups, pickerTrigger, onSelectPage, onPageSaved, pageList, onDirty, darkMode, canUseMedia, access, layout, onLayoutChange, previouslyUsedKeyphrases, inboundInternalLinkCount }) {
  const { path, title } = selected;
  const [page, setPage] = useState(null);
  const [draft, setDraft] = useState({});
  const [identity, setIdentity] = useState({ pageTitle: '', slug: path.split('/').at(-1) });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [audit, setAudit] = useState(null);
  const [imageField, setImageField] = useState('');
  const auditHeading = useRef(null);
  const { section, mode, pane, device } = layout;
  const pageReady = Boolean(page && !page.error);
  const pageLayout = pageReady ? page : { path, status: selected.status, ...access };
  const { normalized, preview, invalid } = useMemo(() => prepareSeo(draft), [draft]);
  const pageTitle = identity.pageTitle.trim();
  const nextPath = page?.canEditPermalink ? getManagedPermalink(path, identity.slug) : path;
  const previewPath = nextPath || path;
  const titleChanged = page?.canEditContent && pageTitle !== (page.pageTitle || '');
  const dirty = Boolean(page?.canEdit && (titleChanged || nextPath !== path || JSON.stringify(normalized) !== JSON.stringify(page.seo)));

  useEffect(() => {
    const controller = new AbortController();
    fetchPageSeo(path, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setPage(data);
      setDraft(data.seo);
      setIdentity({ pageTitle: data.pageTitle || '', slug: path.split('/').at(-1) });
    }).catch((error) => {
      if (!controller.signal.aborted) setPage({ error: error.message });
    });
    return () => controller.abort();
  }, [loadAttempt, path]);

  useEffect(() => onDirty(dirty || saving), [dirty, onDirty, saving]);

  const origin = window.location.origin;
  const seoDefaults = useMemo(() => ({
    ...page?.defaults,
    ...(getManagedPuckPagePath(path) && pageTitle ? { title: pageTitle } : {}),
  }), [page?.defaults, pageTitle, path]);
  const defaults = resolvePageHead({ path: previewPath, origin, seo: seoDefaults });
  const head = useMemo(() => resolvePageHead({
    path: previewPath, origin, seo: { ...seoDefaults, ...preview, canonicalUrl: preview.canonicalUrl === path ? previewPath : preview.canonicalUrl },
  }), [origin, path, preview, previewPath, seoDefaults]);
  const keywordSettings = useMemo(() => focusKeywordAnalysis(preview), [preview]);
  const keyphrase = keywordSettings.focusKeyphrase;
  const draftChecks = useDeferredValue(useMemo(() => ({
    title: head.title,
    metaDescription: head.description,
    canonicalUrl: head.canonicalUrl,
    siteUrl: origin,
    slug: previewPath,
    ...keywordSettings,
    inboundInternalLinkCount,
    previouslyUsedKeyphrases,
    ...contentAnalysisSettings(preview.analysis, page?.analysisContext),
  }), [head.canonicalUrl, head.description, head.title, inboundInternalLinkCount, keywordSettings, origin, page?.analysisContext, preview.analysis, previewPath, previouslyUsedKeyphrases]));
  const metadataReport = useMemo(() => analyzePageContent(draftChecks), [draftChecks]);
  const { run, snapshot, report = metadataReport } = audit || {};
  const canRunAudit = Boolean(page && (page.status === 'published' || page.canEditContent));
  const auditState = run ? 'loading' : audit?.error ? 'error' : snapshot ? 'ready' : 'idle';

  const renderAuditPage = useCallback(() => {
    setAudit((current) => current?.run === run ? { ...current, progress: 'Rendering the public page…' } : current);
  }, [run]);

  const finishAudit = useCallback(({ snapshot: livePage, error }) => {
    if (error) {
      setAudit((current) => current?.run === run ? { error } : current);
      return;
    }
    const { focusKeyphrase } = run.settings;
    const result = {
      snapshot: livePage,
      draft: run.draft,
      focusKeyphrase,
      report: analyzePageContent({
        ...run.settings,
        ...contentAnalysisSettings(run.analysis, run.context, livePage),
        title: livePage.title,
        metaDescription: livePage.description,
        canonicalUrl: livePage.canonical,
        content: livePage.html,
        internalLinks: livePage.internalLinks,
        externalLinks: livePage.externalLinks,
        images: livePage.images,
      }),
      inspection: inspectPage(livePage, focusKeyphrase),
      checkedAt: new Date().toISOString(),
    };
    setAudit((current) => current?.run === run ? result : current);
  }, [run]);

  function runAudit() {
    if (!canRunAudit || run || saving) return;
    const draftPage = page.status !== 'published';
    setAudit({
      run: {
        id: Date.now(),
        draft: draftPage,
        settings: { siteUrl: origin, slug: path, ...keywordSettings, inboundInternalLinkCount, previouslyUsedKeyphrases },
        analysis: preview.analysis,
        context: page.analysisContext,
      },
      progress: draftPage ? 'Rendering the saved draft…' : 'Checking the public URL…',
    });
  }

  function patchDraft(patch) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setFeedback(null);
  }

  function update(field, value) {
    patchDraft({ [field]: value });
  }

  function updateIdentity(field, value) {
    setIdentity((previous) => ({ ...previous, [field]: value }));
    setFeedback(null);
  }

  function selectImage(fileUrl) {
    update(imageField, fileUrl);
    setImageField('');
  }

  function reloadSettings() {
    if (dirty && !window.confirm('Reload this page’s SEO settings and discard unsaved changes?')) return;
    setPage(null);
    setFeedback(null);
    setAudit(null);
    setLoadAttempt((value) => value + 1);
  }

  async function save() {
    if (!page?.canEdit || !dirty || saving) return;
    if (!nextPath || (titleChanged && getManagedPuckPagePath(path) && !pageTitle)) {
      onLayoutChange({ pane: 'editor', section: 'search' });
      setFeedback({ error: !nextPath ? 'Enter a valid URL slug.' : 'Enter a page name.' });
      return;
    }
    if (!normalized) {
      const invalidSection = invalid.has('canonicalUrl') ? 'indexing'
        : invalid.has('socialImage') || invalid.has('twitterImage') ? 'social'
          : invalid.has('schemaJson') ? 'schema' : 'analysis';
      onLayoutChange({ pane: 'editor', section: invalidSection });
      setFeedback({ error: 'Check the highlighted SEO fields before saving.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await savePageSeo(path, normalized, page.revision, {
        slug: nextPath === path ? undefined : identity.slug,
        pageTitle: titleChanged ? pageTitle : undefined,
      });
      setPage(saved);
      setDraft(saved.seo);
      setIdentity({ pageTitle: saved.pageTitle || '', slug: saved.path.split('/').at(-1) });
      setAudit(null);
      setFeedback({ saved: saved.status === 'published' ? 'SEO settings saved to the live page.' : 'SEO settings saved to the draft.' });
      onPageSaved(saved.path);
    } catch (error) {
      setFeedback({ error: error.message, conflict: error.status === 409 });
    } finally {
      setSaving(false);
    }
  }

  const toolbarError = page?.error || feedback?.error;
  const toolbarMessage = feedback?.saved || (dirty ? 'Unsaved changes' : '');
  const openLive = pageReady && page.status === 'published';
  const editContent = pageReady && page.canEditContent;

  return (
    <div className="space-y-4">
      <div className={`${CARD} px-3 py-2 sm:px-4 lg:mx-4`} aria-busy={!page}>
        <div className="seo-page-toolbar">
          <SeoPagePicker groups={groups} selected={selected} status={pageLayout.status} trigger={pickerTrigger} onSelect={onSelectPage} pageList={pageList} />
          <div className="flex min-h-10 items-center justify-end gap-2">
            <a href={openLive ? path : undefined} target="_blank" rel="noreferrer" aria-label="Open live" title="Open live"
              className={`${BUTTON} max-sm:w-11 max-sm:px-0 ${openLive ? '' : 'invisible'}`}>
              <ArrowUpRight aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Open live</span>
            </a>
            <Link to={puckEditorSearch(path)} aria-label="Edit content" title="Edit content"
              className={`${BUTTON} max-sm:w-11 max-sm:px-0 ${editContent ? '' : 'invisible'}`} onClick={(event) => {
                if (!editContent || saving || (dirty && !window.confirm('Open the page editor and discard unsaved SEO changes?'))) event.preventDefault();
              }}><SquarePen aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Edit content</span></Link>
            <button type="button" disabled={!pageReady || !dirty || saving} onClick={save}
              className={`${PRIMARY} min-w-28 ${pageLayout.canEdit ? '' : 'invisible'}`}>
              <Save aria-hidden="true" className="size-4" />{saving ? 'Saving…' : 'Save SEO'}
            </button>
          </div>
        </div>
        {toolbarError ? (
          <div role="alert" className="mt-2 flex flex-wrap gap-x-2 text-xs leading-5 text-rose-800 dark:text-rose-200">{toolbarError}
            {(page?.error || feedback?.conflict) && <button type="button" className="cursor-pointer font-semibold underline" onClick={reloadSettings}>{page?.error ? 'Retry' : 'Reload settings'}</button>}
          </div>
        ) : (
          <p role="status" className={toolbarMessage ? 'seo-muted mt-2 flex items-center gap-1.5 text-xs leading-5' : 'sr-only'}>
            {feedback?.saved && <Check aria-hidden="true" className="size-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />}
            {toolbarMessage}
          </p>
        )}
      </div>

      <div role="group" aria-label="Page editor layout" className="seo-mobile-layout seo-editor-tabs">
        <button type="button" aria-pressed={pane === 'editor'} aria-controls="seo-editor-pane" className={`${TAB} flex-1`} onClick={() => onLayoutChange({ pane: 'editor' })}><SquarePen aria-hidden="true" className="size-4" /> Editor</button>
        <button type="button" aria-pressed={pane === 'preview'} aria-controls="seo-preview-pane" className={`${TAB} flex-1`} onClick={() => onLayoutChange({ pane: 'preview' })}><Monitor aria-hidden="true" className="size-4" /> Preview</button>
      </div>
      <div className="seo-editing-grid" data-pane={pane}>
        <div id="seo-editor-pane" className="seo-editor-pane min-w-0">
          <SeoFields section={section} onSection={(next) => onLayoutChange({ section: next, ...(next === 'search' || next === 'social' ? { mode: next } : {}) })} draft={draft} onChange={update} onPatch={patchDraft}
            defaults={defaults} head={head} page={pageLayout} path={previewPath} pageName={title} identity={identity} onIdentityChange={updateIdentity}
            heading={snapshot?.heading} readOnly={!pageLayout.canEdit} disabled={!pageReady || saving} unavailable={!pageReady} invalid={invalid}
            onPickImage={canUseMedia && pageLayout.canEdit ? setImageField : undefined} />
        </div>
        <div id="seo-preview-pane" className="seo-preview-pane min-w-0 space-y-3">
          <SeoPreview mode={mode} onMode={(mode) => onLayoutChange({ mode })} head={head} page={pageLayout} revision={page?.revision}
            deviceSize={device} onDeviceChange={(device) => onLayoutChange({ device })} unavailable={!pageReady} />
          <SeoHealth report={report} state={auditState} unavailable={!pageReady} onReview={() => {
            auditHeading.current?.scrollIntoView({ block: 'start' });
            auditHeading.current?.focus({ preventScroll: true });
          }} />
        </div>
      </div>

      {run && (
        <PageAuditRunner key={run.id} path={path} draft={run.draft} auditId={run.id} onRender={renderAuditPage} onFinish={finishAudit} />
      )}
      {pageReady && <>
        <SeoAudit audit={audit} report={report} canRun={canRunAudit} canEdit={page.canEdit} keyphrase={draft.focusKeyphrase || ''}
          onKeyphrase={(value) => update('focusKeyphrase', value)} state={auditState} headingRef={auditHeading} onRun={runAudit} saving={saving} />
        <Suspense fallback={<CyanBarsLoader compact label="Loading SEO assistant" />}><SeoAssistant head={head} html={snapshot?.html} keyphrase={keyphrase} report={report} canEdit={page.canEdit && !saving}
          onApply={(field, value) => { update(field, value); onLayoutChange({ section: 'search', mode: 'search', pane: 'editor' }); }} /></Suspense>
      </>}
      {imageField && (
        <Suspense fallback={<CyanBarsLoader label="Loading File Manager" />}>
          <SeoImagePicker darkMode={darkMode} onSelect={selectImage} onClose={() => setImageField('')} />
        </Suspense>
      )}
    </div>
  );
}

export default function PowerSeoPanel({ darkMode, canUseMedia, user }) {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState('pages');
  const [layout, setLayout] = useState({ section: 'search', mode: 'search', pane: 'editor', device: 'desktop' });
  const [crawl, setCrawl] = useState(null);
  const [searchImports, setSearchImports] = useState({});
  const dirty = useRef(false);
  const pagePickerTrigger = useRef(null);
  const onDirty = useCallback((value) => { dirty.current = value; }, []);
  const { pages, pending, error, refresh } = usePublishedPuckPages({ includeDrafts: true, includeKeyphrases: true });
  const path = getPublicCmsPagePath(params.get('page')) || '/';
  const groups = useMemo(() => {
    const stored = new Map(pages.map(({ path: url, pageTitle, focusKeyphrase, excludeFromSitemap }) => [url, { ...(pageTitle && { title: pageTitle }), focusKeyphrase, excludeFromSitemap }]));
    return [...PUBLIC_GROUPS.map((group) => ({ ...group, pages: group.pages.map((entry) => ({ ...entry, ...stored.get(entry.path) })) })),
      ...listedGroup('Custom Pages', pages, getLandingPagePath), ...listedGroup('Blog posts', pages, getBlogPagePath)];
  }, [pages]);
  const published = useMemo(() => groups.flatMap((group) => group.pages).filter((entry) => entry.status === 'published'), [groups]);
  const previouslyUsedKeyphrases = useMemo(() => published.flatMap((entry) => entry.path !== path && entry.focusKeyphrase
    ? [{ keyphrase: entry.focusKeyphrase, postTitle: entry.title, postUrl: new URL(entry.path, window.location.origin).href }] : []), [path, published]);
  const siteReport = useMemo(() => crawl && !crawl.queue.length ? buildSiteReport(crawl.outcomes, published, window.location.origin) : null, [crawl, published]);
  const listed = groups.flatMap((group) => group.pages).find((entry) => entry.path === path);
  const selected = listed || { path, title: path };
  const canEditContent = canEditDashboardPage(user, Boolean(getBlogPagePath(path)));
  const access = {
    canEditContent,
    canEditPermalink: canEditContent && Boolean(getManagedPuckPagePath(path)) && !getLegacyBlogPost(path),
    canEdit: canEditContent || hasDashboardPermission(user, 'power-seo.edit'),
  };

  const finish = useCallback((id, pagePath, outcome) => setCrawl((current) => {
    if (current?.id !== id || !current.queue.includes(pagePath)) return current;
    return { ...current, queue: current.queue.filter((value) => value !== pagePath), outcomes: { ...current.outcomes, [pagePath]: outcome } };
  }), []);

  async function startCrawl(targets) {
    const id = crypto.randomUUID();
    setCrawl({ id, queue: [], outcomes: {}, starting: true });
    try {
      const { rules } = await fetchSeoRedirects();
      const redirectSources = new Set(rules.map(({ from }) => from));
      const queue = targets.map(({ path: url }) => url).filter((url) => !redirectSources.has(url));
      setCrawl({ id, queue, outcomes: {}, total: queue.length, skipped: targets.length - queue.length });
    } catch (failure) {
      setCrawl({ id, queue: [], outcomes: {}, error: failure.message });
    }
  }

  useEffect(() => {
    function warn(event) {
      if (!dirty.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  function navigate(nextView, nextPath) {
    if (dirty.current && !window.confirm('Leave this section and discard unsaved changes?')) return false;
    dirty.current = false;
    setView(nextView);
    if (nextPath) {
      setParams((current) => {
        const next = new URLSearchParams(current);
        next.set('page', nextPath);
        return next;
      });
      requestAnimationFrame(() => pagePickerTrigger.current?.focus({ preventScroll: true }));
    }
    return true;
  }

  function handlePageSaved(nextPath) {
    refresh();
    if (nextPath === path) return;
    dirty.current = false;
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', nextPath);
      return next;
    }, { replace: true });
    notify.updated('Page permalink saved.');
    if (!moveLocalPuckDraft(path, nextPath)) notify.error('The local Puck draft is still stored under the previous URL.');
  }

  return (
    <section aria-labelledby="power-seo-heading" className="seo-workspace space-y-4 sm:space-y-5">
      <SeoAuditFrames crawl={crawl} finish={finish} />
      <header className="seo-banner">
        <div className="flex items-center gap-3.5 px-4 py-4 sm:gap-4 sm:px-7 sm:py-7">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/12 text-violet-100 sm:size-14"><SearchCheck aria-hidden="true" className="size-6 sm:size-7" /></span>
          <div className="min-w-0">
            <ApexPanelPageHeading onDarkSurface id="power-seo-heading" className="text-3xl leading-none font-extrabold tracking-[-0.045em] sm:text-[2.5rem]">Power SEO</ApexPanelPageHeading>
            <p className="mt-1.5 text-sm leading-normal text-indigo-100/90 sm:mt-2">Search, social previews, and site health.</p>
          </div>
        </div>
        <div role="group" aria-label="Power SEO views" className="seo-banner-nav">
          {WORKSPACE_VIEWS.map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => { if (view !== id) navigate(id); }}
              className="seo-nav-button"><Icon aria-hidden="true" className="size-4 shrink-0" />{label}</button>
          ))}
        </div>
      </header>

      {view === 'pages' ? (
        <PageWorkspace key={path} selected={selected} groups={groups} pickerTrigger={pagePickerTrigger} onSelectPage={(url) => navigate('pages', url)} onPageSaved={handlePageSaved}
          onDirty={onDirty} darkMode={darkMode} canUseMedia={canUseMedia} previouslyUsedKeyphrases={previouslyUsedKeyphrases}
          inboundInternalLinkCount={siteReport?.graph.nodes.get(new URL(path, window.location.origin).href)?.inboundCount}
          pageList={{ pending, error, refresh }} access={access} layout={layout} onLayoutChange={(update) => setLayout((current) => ({ ...current, ...update }))} />
      ) : view === 'audit' ? <SeoSiteAudit pages={published} groups={groups} crawl={crawl} onStart={startCrawl} onCancel={() => setCrawl((current) => ({ ...current, queue: [], cancelled: true }))} report={siteReport} onOpenPage={(url) => navigate('pages', url)} />
        : view === 'performance' ? <Suspense fallback={<CyanBarsLoader label="Loading performance report" />}><SeoSearchPerformance auditResults={siteReport?.audit.pageResults} imports={searchImports} setImports={setSearchImports} /></Suspense>
          : <SeoSiteTools groups={groups} onDirty={onDirty} />}
    </section>
  );
}
