import { cloneElement, isValidElement, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Puck, usePuck } from '@puckeditor/core';
import { ArrowUpRight, Eye, History, Layers, Menu, Moon, Pencil, SearchCheck, Settings2, Sun, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import '@puckeditor/core/no-external.css';
import './puckEditorTheme.css';
import { getBlogPageSummary, getLegacyBlogPost } from '../../../backend/shared/blogPages.js';
import { getBlogPagePath, getLandingPagePath, getManagedPermalink, LEGACY_PUCK_REVISION } from '../../../backend/shared/cmsPages.js';
import { getPublicPagePath, PUBLIC_PAGE_GROUPS } from '../../../backend/shared/publicPages.js';
import { countPuckBlocks } from '../../../backend/shared/puckContent.js';
import { normalizePageSeo } from '../../../backend/shared/pageSeo.js';
import { usePortal } from '../../../PTEDashboard/shared/portalContext';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import ScrollRestoration from '../../../frontend/src/components/common/ScrollRestoration';
import { notify } from '../../../frontend/src/notifications';
import RecycleBinDialog from '../../components/recycle-bin/RecycleBinDialog';
import BlogScheduleDialog from './BlogScheduleDialog';
import BuiltInPagePreview from './BuiltInPagePreview';
import { formatBlogPublishTime } from './blogPublicationTime';
import { blogPuckConfig, puckConfig } from './puckConfig';
import { clearLocalDraft, moveLocalPuckDraft, readLocalDraft, writeLocalDraft } from './puckDraftStorage';
import { puckEditorSearch } from './puckEditorRoute';
import { headingAnalyzerPlugin, jsonToolsPlugin, templatesPlugin } from './puckPlugins';
import usePublishedPuckPages from './usePublishedPuckPages';
import usePuckPreviewTheme from './usePuckPreviewTheme';
import {
  deletePuckPageSections,
  fetchPuckPage,
  fetchTrashedPuckPages,
  publishPuckPage,
  restorePuckPage,
} from './puckPageApi';

const EMPTY_PAGE = { root: { props: {} }, content: [] };
const PuckSeoPanel = lazy(() => import('../power-seo/PuckSeoPanel'));
const PUCK_PLUGINS = [templatesPlugin, headingAnalyzerPlugin, jsonToolsPlugin];
const PUCK_PERMISSIONS = { drag: true, duplicate: true, delete: true, edit: true, insert: true };

function findPageTitle(path, groups) {
  for (const group of groups) {
    for (const [title, url, coreUrl] of group.pages) {
      if (url === path) return title;
      if (coreUrl === path) return `PTE Core ${title}`;
    }
  }
  return path;
}

function EditorHeaderActions({ children, onRequestClear, hasContent, canClear, busy }) {
  const { appState, dispatch } = usePuck();
  const isPreview = appState.ui.previewMode === 'interactive';
  const hasSeo = Object.values(appState.data.root?.props?.seo || {}).some(Boolean);

  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => dispatch({ type: 'setUi', ui: { plugin: { current: 'seo' }, leftSideBarVisible: true, mobilePanelExpanded: true } })}
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--puck-color-border)] px-2.5 text-xs font-semibold hover:bg-[var(--puck-color-interactive-neutral-hover)]"
        aria-label="Page settings" title="Page settings">
        <Settings2 aria-hidden="true" className="size-3.5" />
        <span className="hidden sm:inline">Page settings</span>
      </button>
      <button
        type="button"
        onClick={() => dispatch({ type: 'setUi', ui: { previewMode: isPreview ? 'edit' : 'interactive' } })}
        title={isPreview ? 'Switch back to editor controls' : 'Preview interactive layout'}
        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition ${
          isPreview
            ? 'border-[var(--puck-color-interactive)] bg-[var(--puck-color-interactive)] text-[color:var(--puck-button-primary-color-text,white)]'
            : 'border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] text-[color:var(--puck-color-text)] hover:bg-[var(--puck-color-interactive-neutral-hover)]'
        }`}
      >
        {isPreview ? <Pencil className="size-3.5" /> : <Eye className="size-3.5" />}
        <span>{isPreview ? 'Edit' : 'Preview'}</span>
      </button>
      {canClear && (hasContent || hasSeo) && (
        <button
          type="button"
          onClick={onRequestClear}
          disabled={busy}
          title="Clear published page content and SEO settings"
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
        >
          <Trash2 className="size-3.5" />
          <span>Clear</span>
        </button>
      )}
      {isValidElement(children) ? cloneElement(children, { type: 'button', disabled: busy || children.props.disabled }) : children}
    </div>
  );
}

function PageEditor({
  path,
  groups,
  publishedCounts,
  listedBlogStatus,
  onRefreshPublishedList,
  onSelectPage,
  onRemoveLandingPage,
  onOpenNavigation,
  navigationOpen,
}) {
  const { portalDarkMode, setPortalDarkMode, appearanceLocked } = usePortal();
  const [page, setPage] = useState({});
  const [attempt, setAttempt] = useState(0);
  const [editorRevision, setEditorRevision] = useState(0);
  const [status, setStatus] = useState({});
  const [dirty, setDirty] = useState(false);
  const [blockCount, setBlockCount] = useState(0);
  const [blogPost, setBlogPost] = useState(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [pendingDraft, setPendingDraft] = useState(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [recycleOpen, setRecycleOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const publishing = useRef(false);
  const loadedSnapshotRef = useRef('');
  const latestDataRef = useRef(EMPTY_PAGE);
  const pageRevision = useRef(null);
  const standalone = Boolean(getLandingPagePath(path));
  const blog = Boolean(getBlogPagePath(path));
  const managed = standalone || blog;
  const canEditPermalink = managed && !getLegacyBlogPost(path);
  const blogStatus = listedBlogStatus === 'published' ? 'published' : blogPost?.status;
  const published = blog ? blogStatus === 'published' : !standalone || Object.hasOwn(publishedCounts, path);
  const canScheduleBlog = blog && page.data && blogStatus !== 'published';
  const plugins = useMemo(() => [...PUCK_PLUGINS, {
    name: 'seo',
    label: 'Page & SEO',
    icon: <SearchCheck className="size-4" />,
    render: () => (
      <Suspense fallback={null}>
        <PuckSeoPanel path={path} standalone={managed} canEditPermalink={canEditPermalink} published={published} />
      </Suspense>
    ),
  }], [path, managed, canEditPermalink, published]);
  const selectedTitle = (page.title ?? page.data?.root?.props?.pageTitle) || findPageTitle(path, groups);

  useEffect(() => {
    const controller = new AbortController();
    fetchPuckPage(path, { signal: controller.signal, editor: true })
      .then((data) => {
        if (controller.signal.aborted) return;
        const { revision, publishedAt: _publishedAt, publicationStatus: _publicationStatus, ...resolved } = data ?? EMPTY_PAGE;
        if (blog) setBlogPost(getBlogPageSummary(path, data));
        pageRevision.current = revision || LEGACY_PUCK_REVISION;
        const snapshot = JSON.stringify(resolved);
        loadedSnapshotRef.current = snapshot;
        latestDataRef.current = resolved;
        setPage({ data: resolved });
        setDirty(false);
        setBlockCount(countPuckBlocks(resolved));

        const localDraft = readLocalDraft(path);
        if (Array.isArray(localDraft?.content) && JSON.stringify(localDraft) !== snapshot) {
          setPendingDraft(localDraft);
        } else {
          setPendingDraft(null);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setPage({ error: error.message, missing: managed && error.status === 404 });
      });
    return () => controller.abort();
  }, [attempt, path, blog, managed]);

  const handleEditorChange = useCallback(
    (nextData) => {
      latestDataRef.current = nextData;
      const nextCount = countPuckBlocks(nextData);
      setBlockCount(nextCount);
      const changed = JSON.stringify(nextData) !== loadedSnapshotRef.current;
      setDirty(changed);
      if (changed) {
        writeLocalDraft(path, nextData);
      } else {
        clearLocalDraft(path);
      }
    },
    [path]
  );

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    latestDataRef.current = pendingDraft;
    setPage({ data: pendingDraft });
    setBlockCount(countPuckBlocks(pendingDraft));
    setDirty(true);
    setPendingDraft(null);
    setEditorRevision((prev) => prev + 1);
    notify.info(`Restored unsaved local draft for ${selectedTitle}`);
  };

  async function handleSave(data, publicationMode = 'publish', publishAt) {
    if (publishing.current) return;
    const slug = canEditPermalink ? data.root?.props?.permalinkSlug : undefined;
    if (slug !== undefined && !getManagedPermalink(path, slug)) {
      setStatus({ error: true, message: 'Enter a valid URL slug in Page settings.' });
      return;
    }
    if (!normalizePageSeo(data.root?.props?.seo)) {
      setStatus({ error: true, message: 'Check the SEO fields. Canonical and social image URLs must be site paths or HTTPS links.' });
      return;
    }
    const startDraft = latestDataRef.current;
    publishing.current = true;
    const draft = publicationMode === 'draft';
    const scheduling = publicationMode === 'schedule';
    setStatus({ pending: true, message: draft ? 'Saving draft…' : scheduling ? 'Scheduling post…' : 'Publishing page…' });
    try {
      const saved = await publishPuckPage(path, data, pageRevision.current, { publicationMode, publishAt, slug });
      pageRevision.current = saved.revision;
      setPage((current) => ({ ...current, title: saved.root?.props?.pageTitle || '' }));
      const savedPath = saved.path || path;
      if (blog) setBlogPost(getBlogPageSummary(savedPath, saved));
      loadedSnapshotRef.current = JSON.stringify(data);
      const newerDraft = latestDataRef.current !== startDraft && JSON.stringify(latestDataRef.current) !== loadedSnapshotRef.current;
      if (!newerDraft) clearLocalDraft(path);
      setPendingDraft(null);
      setDirty(newerDraft);
      setScheduleOpen(false);
      setStatus({ message: draft ? 'Draft saved.' : scheduling ? 'Post scheduled.' : 'Published.' });
      onRefreshPublishedList();
      notify.updated(`${draft ? 'Saved draft for' : scheduling ? 'Scheduled' : 'Published'} ${selectedTitle}`, {
        recordAdmin: true,
        section: 'Puck Editor',
      });
      if (savedPath !== path) {
        if (newerDraft && !moveLocalPuckDraft(path, savedPath, latestDataRef.current)) {
          notify.error('The permalink was saved. The newer local draft is still stored under the previous URL.');
        }
        onSelectPage(savedPath, { replace: true });
      }
    } catch (error) {
      setStatus({ error: true, message: error.message });
      notify.error(error.message || 'Could not save the page.');
    } finally {
      publishing.current = false;
    }
  }

  async function handleConfirmClearPage() {
    setClearing(true);
    try {
      const { deleted } = await deletePuckPageSections(path, pageRevision.current);
      pageRevision.current = LEGACY_PUCK_REVISION;
      clearLocalDraft(path);
      loadedSnapshotRef.current = JSON.stringify(EMPTY_PAGE);
      latestDataRef.current = EMPTY_PAGE;
      setPendingDraft(null);
      setDirty(false);
      setBlockCount(0);
      setPage({ data: EMPTY_PAGE });
      setEditorRevision((prev) => prev + 1);
      setClearModalOpen(false);
      setStatus({ message: deleted ? 'Saved content moved to the Pages Recycle Bin.' : 'Page cleared.' });
      onRefreshPublishedList();
      if (deleted) notify.deleted(`Moved saved content for ${selectedTitle} to the Recycle Bin.`, {
        recordAdmin: true,
        section: 'Puck Editor',
      });
      if (standalone) onRemoveLandingPage();
    } catch (error) {
      setStatus({ error: true, message: error.message });
      notify.error(error.message || 'Could not clear page sections.');
    } finally {
      setClearing(false);
    }
  }

  const renderCanvas = useMemo(() => {
    const builtInPath = getPublicPagePath(path);
    return function PagePreview({ children, document: previewDocument }) {
      usePuckPreviewTheme(previewDocument);
      return (
        <>
          <ScrollRestoration targetDocument={previewDocument ?? null} scope="puck-canvas" />
          {builtInPath && <BuiltInPagePreview path={builtInPath} />}
          {children}
        </>
      );
    };
  }, [path]);

  const overrides = useMemo(
    () => ({
      iframe: renderCanvas,
      headerActions: ({ children }) => (
        <EditorHeaderActions
          onRequestClear={() => setClearModalOpen(true)}
          hasContent={blockCount > 0 || Object.hasOwn(publishedCounts, path)}
          canClear={!blog}
          busy={status.pending || clearing}
        >
          {children}
        </EditorHeaderActions>
      ),
    }),
    [blockCount, blog, clearing, path, publishedCounts, renderCanvas, status.pending]
  );

  const totalPublishedPages = Object.keys(publishedCounts).length;

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] px-2 py-1.5 text-[color:var(--puck-color-text)] sm:px-3">
        <button
          type="button"
          onClick={onOpenNavigation}
          aria-label="Open admin sidebar"
          aria-expanded={navigationOpen}
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 lg:hidden"
        >
          <Menu aria-hidden="true" className="size-4" />
        </button>

        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold sm:max-w-md">
          <span className="sr-only shrink-0 sm:not-sr-only">Public page</span>
          <select
            value={path}
            onChange={(event) => onSelectPage(event.target.value)}
            disabled={status.pending || clearing}
            className="h-9 min-w-0 flex-1 rounded-md border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] px-2 text-sm disabled:opacity-60"
          >
            {groups.map(({ label, pages }) => (
              <optgroup key={label} label={label}>
                {pages.flatMap(([title, url, coreUrl]) => {
                  const mainCount = publishedCounts[url];
                  const coreCount = coreUrl ? publishedCounts[coreUrl] : 0;
                  return [
                    <option key={url} value={url}>
                      {title}{mainCount ? ` (${mainCount} blocks)` : ''}
                    </option>,
                    coreUrl && (
                      <option key={coreUrl} value={coreUrl}>
                        PTE Core {title}{coreCount ? ` (${coreCount} blocks)` : ''}
                      </option>
                    ),
                  ];
                })}
              </optgroup>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {!blog && <button type="button" aria-haspopup="dialog" disabled={status.pending || clearing}
            onClick={() => setRecycleOpen(true)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--puck-color-border)] px-2.5 text-xs font-semibold hover:bg-[var(--puck-color-interactive-neutral-hover)] disabled:opacity-60">
            <Trash2 aria-hidden="true" className="size-3.5" /> Recycle Bin
          </button>}
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            <Layers className="size-3.5 text-cyan-700 dark:text-cyan-400" />
            <span>{page.data ? blockCount : '—'} {page.data && blockCount === 1 ? 'block' : 'blocks'}</span>
            {totalPublishedPages > 0 && (
              <span className="opacity-65">· {totalPublishedPages} {totalPublishedPages === 1 ? 'live page' : 'live pages'}</span>
            )}
          </span>

          {blogStatus === 'scheduled' && (
            <time dateTime={blogPost.publishedAt} className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              Publishes {formatBlogPublishTime(blogPost.publishedAt)}
            </time>
          )}

          {dirty && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              Unsaved changes
            </span>
          )}

          {pendingDraft && (
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              <History className="size-3.5" />
              <span>Restore unsaved draft</span>
            </button>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1">
          {canScheduleBlog && (
            <>
              <button
                type="button"
                onClick={() => handleSave(latestDataRef.current, 'draft')}
                disabled={status.pending}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-md border border-[var(--puck-color-border)] px-2.5 text-xs font-semibold hover:bg-[var(--puck-color-interactive-neutral-hover)] disabled:opacity-50"
              >
                {blogStatus === 'scheduled' ? 'Move to drafts' : 'Save draft'}
              </button>
              <button
                type="button"
                onClick={() => { setStatus({}); setScheduleOpen(true); }}
                disabled={status.pending || !blockCount}
                title={blockCount ? undefined : 'Add a block before scheduling'}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-md border border-[var(--puck-color-border)] px-2.5 text-xs font-semibold hover:bg-[var(--puck-color-interactive-neutral-hover)] disabled:opacity-50"
              >
                {blogStatus === 'scheduled' ? 'Reschedule' : 'Schedule'}
              </button>
            </>
          )}
          {!appearanceLocked && (
            <button
              type="button"
              onClick={() => setPortalDarkMode((previous) => !previous)}
              aria-label={portalDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={portalDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="grid size-9 cursor-pointer place-items-center rounded-md hover:bg-[var(--puck-color-interactive-neutral-hover)] focus-visible:outline-2 focus-visible:outline-[var(--puck-color-focus-ring)]"
            >
              {portalDarkMode ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
            </button>
          )}
          {(!blog || blogStatus === 'published') && (
            <a
              href={path}
              target="_blank"
              rel="noopener noreferrer"
              title="Open live page"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-semibold hover:bg-[var(--puck-color-interactive-neutral-hover)]"
            >
              <ArrowUpRight aria-hidden="true" className="size-4" />
              <span className="sr-only sm:not-sr-only">View live</span>
            </a>
          )}
        </div>

        {status.message && !scheduleOpen && (
          <p
            role={status.error ? 'alert' : 'status'}
            className={`basis-full text-xs font-semibold sm:basis-auto ${status.error ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}
          >
            {status.message}
          </p>
        )}
      </div>

      {page.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 p-3 text-sm">
          {page.error}
          {page.missing ? (
            <Link to={blog ? '?view=blog' : '?view=pages&scope=landing'} className="font-semibold underline">{blog ? 'Open Blog' : 'Open public pages'}</Link>
          ) : (
            <button
              type="button"
              className="cursor-pointer font-semibold underline"
              onClick={() => {
                setPage({});
                setAttempt((previous) => previous + 1);
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {!page.error && !page.data && (
        <div aria-busy="true" className="min-h-0 flex-1 bg-[var(--puck-color-surface-muted)]" />
      )}
      {page.data && (
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--puck-color-surface)] text-[color:var(--puck-color-text)]">
          <Puck
            key={`${path}:${editorRevision}`}
            config={blog ? blogPuckConfig : puckConfig}
            data={page.data}
            plugins={plugins}
            permissions={PUCK_PERMISSIONS}
            dnd={{ behavior: 'auto' }}
            headerTitle={selectedTitle}
            headerPath={path}
            onChange={handleEditorChange}
            onPublish={(data) => handleSave(data)}
            overrides={overrides}
            height="100%"
          />
        </div>
      )}

      {scheduleOpen && (
        <BlogScheduleDialog
          publishAt={blogPost?.publishedAt}
          busy={status.pending}
          error={status.error ? status.message : ''}
          onClose={() => { setScheduleOpen(false); setStatus({}); }}
          onSchedule={(publishAt) => handleSave(latestDataRef.current, 'schedule', publishAt)}
        />
      )}

      <ConfirmDeleteModal
        open={clearModalOpen}
        title={standalone ? 'Delete Public Page?' : 'Clear Published Page?'}
        message={standalone ? 'This will take the page offline and move its saved content to the Pages Recycle Bin. Any unsaved local edits will be cleared.' : 'Saved Puck blocks and SEO settings will move to the Pages Recycle Bin. Any unsaved local edits will be cleared.'}
        itemLabel={`${selectedTitle} (${path})`}
        confirmLabel={standalone ? 'Move to Recycle Bin' : 'Clear page'}
        busy={clearing}
        onConfirm={handleConfirmClearPage}
        onCancel={() => !clearing && setClearModalOpen(false)}
      />
      {recycleOpen && <RecycleBinDialog title="Pages" read={fetchTrashedPuckPages} restore={restorePuckPage}
        restoreMessage="The saved content and SEO settings will return to their original URL. Previously published content will be visible again."
        onClose={() => setRecycleOpen(false)} onRestored={(restored) => {
          onRefreshPublishedList();
          if (restored.path === path && !dirty) setAttempt((value) => value + 1);
        }} />}
    </>
  );
}

export default function PuckEditorPanel({ path, onOpenNavigation, navigationOpen, canEditPages, canEditBlog }) {
  const [, setSearchParams] = useSearchParams();
  const { pages, refresh } = usePublishedPuckPages({ includeDrafts: true });
  const publishedCounts = Object.fromEntries(pages.filter(({ status }) => !status || status === 'published')
    .map(({ path: pagePath, blockCount }) => [pagePath, blockCount]));
  const landingPages = pages.filter(({ path: pagePath }) => getLandingPagePath(pagePath))
    .map(({ path: pagePath, pageTitle }) => [pageTitle || pagePath, pagePath]);
  if (getLandingPagePath(path) && !landingPages.some(([, pagePath]) => pagePath === path)) landingPages.push([path, path]);
  const blogPages = pages.filter(({ path: pagePath }) => getBlogPagePath(pagePath))
    .map(({ path: pagePath, pageTitle }) => [pageTitle || pagePath, pagePath]);
  if (getBlogPagePath(path) && !blogPages.some(([, pagePath]) => pagePath === path)) blogPages.push([path, path]);
  const groups = [
    ...(canEditPages ? PUBLIC_PAGE_GROUPS : []),
    ...(canEditPages && landingPages.length ? [{ label: 'Landing pages', pages: landingPages }] : []),
    ...(canEditBlog && blogPages.length ? [{ label: 'Blog posts', pages: blogPages }] : []),
  ];

  return (
    <section aria-labelledby="puck-editor-heading" className="puck-editor flex min-h-0 min-w-0 flex-1 flex-col">
      <h1 id="puck-editor-heading" className="sr-only">Puck Editor</h1>
      {path ? (
        <PageEditor
          key={path}
          path={path}
          groups={groups}
          publishedCounts={publishedCounts}
          listedBlogStatus={pages.find((page) => page.path === path)?.status}
          onRefreshPublishedList={refresh}
          onSelectPage={(pagePath, options) => setSearchParams(puckEditorSearch(pagePath), options)}
          onRemoveLandingPage={() => setSearchParams({ view: 'pages', scope: 'landing' })}
          onOpenNavigation={onOpenNavigation}
          navigationOpen={navigationOpen}
        />
      ) : (
        <div className="p-4 text-sm" role="alert">
          Puck is available for public website pages only. <Link to="?view=pages" className="font-semibold underline">Choose a public page</Link>
        </div>
      )}
    </section>
  );
}
