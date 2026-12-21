import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, FileText, Globe2, Save, SearchCheck, Settings2, SquarePen } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { getBlogPagePath, getLandingPagePath, getPublicCmsPagePath } from '../../../backend/shared/cmsPages.js';
import { normalizePageSeo, resolvePageHead } from '../../../backend/shared/pageSeo.js';
import { PUBLIC_PAGE_GROUPS } from '../../../backend/shared/publicPages.js';
import { uploadMediaFile } from '../../services/superAdminApi';
import { fetchPageSeo, savePageSeo } from '../puck/puckPageApi';
import { puckEditorSearch } from '../puck/puckEditorRoute';
import usePublishedPuckPages from '../puck/usePublishedPuckPages';
import { analyzePageContent, readSeoPageContent } from './analyzePublicPage';
import PublicPagePreview from './PublicPagePreview';
import SeoAudit from './SeoAudit';
import SeoFields from './SeoFields';
import SeoPreview from './SeoPreview';
import SeoSiteTools from './SeoSiteTools';
import { BUTTON, CARD, INPUT, MUTED, PRIMARY } from './seoStyles';

const PUBLIC_GROUPS = PUBLIC_PAGE_GROUPS.map(({ label, pages }) => ({
  label,
  pages: pages.flatMap(([title, path, core]) => [
    { title, path, status: 'published' },
    ...(core ? [{ title: `PTE Core ${title}`, path: core, status: 'published' }] : []),
  ]),
}));
const PAGE_STATUS = { published: 'Published', draft: 'Draft', scheduled: 'Scheduled' };
const FileManagerPicker = lazy(() => import('../file-manager/FileManagerPicker'));

function listedGroup(label, pages, matches) {
  const entries = pages.filter(({ path }) => matches(path)).map(({ path, pageTitle, status }) => ({ path, title: pageTitle || path, status }));
  return entries.length ? [{ label, pages: entries }] : [];
}

function prepareSeo(draft) {
  const preview = { ...draft };
  const invalid = new Set();
  for (const field of ['canonicalUrl', 'socialImage', 'twitterImage']) {
    if (normalizePageSeo({ [field]: draft[field] }) === null) {
      invalid.add(field);
      delete preview[field];
    }
  }
  if (draft.schemaType === 'custom' && !normalizePageSeo({ schemaType: 'custom', schemaJson: draft.schemaJson })) {
    invalid.add('schemaJson');
    preview.schemaType = 'none';
  }
  return { normalized: normalizePageSeo(draft), preview: normalizePageSeo(preview) || {}, invalid };
}

function PageWorkspace({ selected, pageSelector, onDirty, darkMode, canUseMedia }) {
  const { path, title } = selected;
  const [page, setPage] = useState(null);
  const [draft, setDraft] = useState({});
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [section, setSection] = useState('search');
  const [mode, setMode] = useState('search');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [auditAttempt, setAuditAttempt] = useState(0);
  const [content, setContent] = useState(null);
  const [imageField, setImageField] = useState('');
  const [media, setMedia] = useState({});
  const { normalized, preview, invalid } = prepareSeo(draft);
  const dirty = Boolean(page?.canEdit && JSON.stringify(normalized) !== JSON.stringify(page.seo));

  useEffect(() => {
    const controller = new AbortController();
    fetchPageSeo(path, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setPage(data);
      setDraft(data.seo);
    }).catch((error) => {
      if (!controller.signal.aborted) setPage({ error: error.message });
    });
    return () => controller.abort();
  }, [loadAttempt, path]);

  useEffect(() => onDirty(dirty || saving), [dirty, onDirty, saving]);

  const onAuditReady = useCallback((_document, main) => {
    const heading = main.querySelector('h1')?.textContent?.trim();
    setContent({ html: readSeoPageContent(main), heading });
  }, []);
  const onAuditError = useCallback((error) => setContent({ error }), []);
  const origin = window.location.origin;
  const defaults = resolvePageHead({ path, origin, seo: page?.defaults });
  const head = resolvePageHead({ path, origin, seo: { ...page?.defaults, ...preview } });
  const keyphrase = normalized?.focusKeyphrase || draft.focusKeyphrase?.trim() || '';
  const auditSettings = useDeferredValue(useMemo(() => ({
    title: head.title,
    metaDescription: head.description,
    canonicalUrl: head.canonicalUrl,
    siteUrl: origin,
    slug: path,
    content: content?.html,
    focusKeyphrase: keyphrase,
  }), [content?.html, head.canonicalUrl, head.description, head.title, keyphrase, origin, path]));
  const report = useMemo(() => analyzePageContent(auditSettings), [auditSettings]);
  const canRunAudit = Boolean(page && (page.status === 'published' || page.canEditContent));

  function update(field, value) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setFeedback(null);
  }

  function pickImage(field) {
    setMedia({});
    setImageField(field);
  }

  function selectImage(fileUrl) {
    update(imageField, fileUrl);
    setImageField('');
  }

  async function uploadImage(file) {
    if (media.pending) return false;
    setMedia({ pending: true });
    try {
      const uploaded = await uploadMediaFile(file, { purpose: 'image' });
      if (!uploaded?.fileUrl) throw new Error('No image URL was returned.');
      selectImage(uploaded.fileUrl);
      setMedia({});
      return true;
    } catch (error) {
      setMedia({ error: error.message || 'Could not upload the image.' });
      return false;
    }
  }

  function reloadSettings() {
    if (dirty && !window.confirm('Reload this page’s SEO settings and discard unsaved changes?')) return;
    setPage(null);
    setFeedback(null);
    setLoadAttempt((value) => value + 1);
  }

  async function save() {
    if (!page?.canEdit || !dirty || saving) return;
    if (!normalized) {
      if (invalid.has('canonicalUrl')) setSection('indexing');
      else if (invalid.has('socialImage') || invalid.has('twitterImage')) setSection('social');
      else if (invalid.has('schemaJson')) setSection('schema');
      setFeedback({ error: 'Check the highlighted SEO fields before saving.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await savePageSeo(path, normalized, page.revision);
      setPage(saved);
      setDraft(saved.seo);
      setFeedback({ saved: saved.status === 'published' ? 'SEO settings saved to the live page.' : 'SEO settings saved to the draft.' });
    } catch (error) {
      setFeedback({ error: error.message, conflict: error.status === 409 });
    } finally {
      setSaving(false);
    }
  }

  const pageToolbar = (
    <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-3.5 sm:px-5`}>
      <div className="min-w-0 max-w-lg flex-1 basis-64">
        {pageSelector}
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <p className="break-all font-mono text-xs text-slate-600 dark:text-zinc-400">{path}</p>
          {page?.status && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${page.status === 'published' ? 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200' : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200'}`}>{PAGE_STATUS[page.status]}</span>}
        </div>
      </div>
      {page && !page.error && (
        <div className="flex flex-wrap items-center gap-2">
          {page.status === 'published' && <a href={path} target="_blank" rel="noreferrer" className={BUTTON}>Open live<ArrowUpRight aria-hidden="true" className="size-4" /></a>}
          {page.canEditContent && <Link to={puckEditorSearch(path)} className={BUTTON} onClick={(event) => {
            if (saving || (dirty && !window.confirm('Open the page editor and discard unsaved SEO changes?'))) event.preventDefault();
          }}><SquarePen aria-hidden="true" className="size-4" />Edit content</Link>}
          {page.canEdit && <button type="button" disabled={!dirty || saving} onClick={save} className={PRIMARY}><Save aria-hidden="true" className="size-4" />{saving ? 'Saving…' : 'Save SEO'}</button>}
        </div>
      )}
    </div>
  );

  if (!page || page.error) {
    return (
      <div className="space-y-4">
        {pageToolbar}
        <div className={`${CARD} p-5`}>
          {page?.error ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-rose-700 dark:text-rose-300">{page.error}<button type="button" className={BUTTON} onClick={reloadSettings}>Retry</button></div>
            : <p role="status" className={MUTED}>Loading SEO settings for {title}…</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pageToolbar}
      {feedback?.saved && <p role="status" className="rounded-xl bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-900 dark:bg-teal-950 dark:text-teal-200">{feedback.saved}</p>}
      {feedback?.error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">{feedback.error} {feedback.conflict && <button type="button" className="cursor-pointer underline" onClick={reloadSettings}>Reload settings</button>}</p>}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <SeoFields section={section} onSection={(next) => { setSection(next); if (next === 'search' || next === 'social') setMode(next); }} draft={draft} onChange={update}
          defaults={defaults} head={head} path={path} heading={content?.heading} readOnly={!page.canEdit || saving} invalid={invalid}
          onPickImage={canUseMedia && page.canEdit && !saving ? pickImage : undefined} />
        <SeoPreview mode={mode} onMode={setMode} head={head} page={page} revision={page.revision} />
      </div>

      {canRunAudit && !content && (
        <PublicPagePreview key={auditAttempt} path={path} draft={page.status !== 'published'} onReady={onAuditReady} onError={onAuditError} />
      )}
      <SeoAudit report={report} error={content?.error} canRun={canRunAudit} canEdit={page.canEdit} keyphrase={draft.focusKeyphrase || ''}
        onKeyphrase={(value) => update('focusKeyphrase', value)} state={content?.error ? 'error' : content ? 'ready' : canRunAudit ? 'loading' : 'idle'}
        onRun={() => { setContent(null); setAuditAttempt((value) => value + 1); }} />
      {imageField && (
        <Suspense fallback={<p role="status" className={MUTED}>Loading File Manager…</p>}>
          <FileManagerPicker purpose="image" darkMode={darkMode} uploading={media.pending} uploadError={media.error}
            onSelect={({ fileUrl }) => selectImage(fileUrl)} onClose={() => setImageField('')} onUpload={uploadImage} />
        </Suspense>
      )}
    </div>
  );
}

export default function PowerSeoPanel({ darkMode, canUseMedia }) {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState('pages');
  const dirty = useRef(false);
  const onDirty = useCallback((value) => { dirty.current = value; }, []);
  const { pages, pending, error, refresh } = usePublishedPuckPages({ includeDrafts: true });
  const path = getPublicCmsPagePath(params.get('page')) || '/';
  const groups = [...PUBLIC_GROUPS,
    ...listedGroup('Landing pages', pages, getLandingPagePath),
    ...listedGroup('Blog posts', pages, getBlogPagePath)];
  const listed = groups.flatMap((group) => group.pages).find((entry) => entry.path === path);
  const selected = listed || { path, title: path };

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
    if (dirty.current && !window.confirm('Leave this section and discard unsaved changes?')) return;
    dirty.current = false;
    setView(nextView);
    if (nextPath) setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', nextPath);
      return next;
    });
  }

  return (
    <section aria-labelledby="power-seo-heading" className="space-y-4 sm:space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-2xl bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200"><SearchCheck aria-hidden="true" className="size-6" /></span>
          <div>
            <h1 id="power-seo-heading" className="text-2xl font-black tracking-tight sm:text-3xl">Power SEO</h1>
            <p className={`${MUTED} mt-0.5`}>Edit how your pages appear in search and on social platforms.</p>
          </div>
        </div>
        <div role="group" aria-label="Power SEO views" className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {[['pages', 'Pages', FileText], ['tools', 'Site tools', Settings2]].map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => { if (view !== id) navigate(id); }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 aria-pressed:bg-teal-50 aria-pressed:text-teal-800 focus-visible:outline-2 focus-visible:outline-teal-500 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:aria-pressed:bg-teal-950 dark:aria-pressed:text-teal-200"><Icon aria-hidden="true" className="size-4" />{label}</button>
          ))}
        </div>
      </header>

      {view === 'pages' ? (
        <PageWorkspace key={path} selected={selected} onDirty={onDirty} darkMode={darkMode} canUseMedia={canUseMedia} pageSelector={(
          <>
            <label className="block text-sm font-semibold">
              <span className="flex items-center gap-1.5"><Globe2 aria-hidden="true" className="size-4 text-teal-700 dark:text-teal-300" /> Website page</span>
              <select value={path} className={INPUT} onChange={(event) => navigate('pages', event.target.value)}>
                {!listed && <option value={path}>{path}</option>}
                {groups.map(({ label, pages: entries }) => (
                  <optgroup key={label} label={label}>
                    {entries.map((entry) => <option key={entry.path} value={entry.path}>{entry.title}{entry.status === 'published' ? '' : ` (${PAGE_STATUS[entry.status]})`}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            {!pending && error && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Managed pages could not be listed. <button type="button" className="cursor-pointer font-semibold underline" onClick={refresh}>Retry</button></p>}
          </>
        )} />
      ) : <SeoSiteTools groups={groups} onDirty={onDirty} />}
    </section>
  );
}
