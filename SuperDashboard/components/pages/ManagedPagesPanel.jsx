import { useState } from 'react';
import { ArrowUpRight, RotateCcw, Settings, SquarePen } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BLOG_POST_CATEGORIES } from '../../../backend/shared/blogPages.js';
import { getBlogPagePath, getLandingPagePath } from '../../../backend/shared/cmsPages.js';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { puckEditorSearch } from '../../plugins/puck/puckEditorRoute';
import { updateLocalLandingDraft } from '../../plugins/puck/puckDraftStorage';
import { formatBlogPublishTime } from '../../plugins/puck/blogPublicationTime';
import usePublishedPuckPages from '../../plugins/puck/usePublishedPuckPages';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import ManagedPageDetailsForm from './ManagedPageDetailsForm';

const BLOG_VIEWS = [
  ['all', 'All posts'], ['draft', 'Drafts'], ['scheduled', 'Scheduled'], ['published', 'Published'],
];
const STATUS_BADGES = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300',
  scheduled: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  published: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
};
const BLOG_FILTER_INPUT = 'min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950';

function BlogFilters({ view, query, category, onFilter }) {
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Blog status" className="flex flex-wrap gap-1.5">
        {BLOG_VIEWS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => onFilter('status', id === 'all' ? '' : id)}
            className="cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold hover:bg-slate-100 aria-pressed:bg-cyan-100 aria-pressed:text-cyan-900 dark:hover:bg-zinc-800 dark:aria-pressed:bg-cyan-950 dark:aria-pressed:text-cyan-200"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
        <input
          type="search"
          aria-label="Search blog posts"
          placeholder="Search by title or URL"
          value={query}
          onChange={(event) => onFilter('q', event.target.value)}
          className={BLOG_FILTER_INPUT}
        />
        <select aria-label="Blog category" value={category} onChange={(event) => onFilter('category', event.target.value)} className={BLOG_FILTER_INPUT}>
          <option value="">All categories</option>
          {BLOG_POST_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
    </div>
  );
}

export default function ManagedPagesPanel({ creating, kind = 'landing', archive }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const live = usePublishedPuckPages({ includeDrafts: true });
  const { pages, pending, error, refresh } = archive || live;
  const blog = kind === 'blog';
  const listHref = blog ? '?view=blog' : '?view=pages&scope=landing';
  const matchPath = blog ? getBlogPagePath : getLandingPagePath;
  const entries = pages.filter(({ path }) => matchPath(path));
  const view = BLOG_VIEWS.find(([id]) => id === searchParams.get('status'))?.[0] || 'all';
  const query = searchParams.get('q') || '';
  const category = BLOG_POST_CATEGORIES.find((item) => item === searchParams.get('category')) || '';
  const search = query.trim().toLowerCase();
  const visibleEntries = blog ? entries.filter((page) => (
    (view === 'all' || page.status === view) &&
    (!category || page.category === category) &&
    `${page.pageTitle} ${page.path}`.toLowerCase().includes(search)
  )) : entries;
  const listLabel = blog ? 'Blog posts' : 'Custom public pages';

  function filterPosts(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: key === 'q' });
  }

  function saveSettings(saved) {
    const movedDraft = updateLocalLandingDraft(editing.path, saved);
    setNotice(movedDraft ? { text: 'Page settings saved.' } : { error: true, text: 'Page settings saved. The local Puck draft could not be moved in this browser.' });
    setEditing(null);
    refresh();
  }

  return (
    <div className="space-y-5">
      {!archive && (creating ? (
        <ManagedPageDetailsForm kind={kind} key="new" onCancel={() => navigate(listHref, { replace: true })} onSave={({ path }) => navigate(puckEditorSearch(path), { replace: true })} />
      ) : editing && <ManagedPageDetailsForm key={editing.path} page={editing} onSave={saveSettings} onCancel={() => setEditing(null)} />)}

      {notice && <p role={notice.error ? 'alert' : 'status'} className="text-sm">{notice.text}</p>}
      <section aria-labelledby="managed-pages-list" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <h2 id="managed-pages-list" className="text-sm font-bold">{listLabel}</h2>
        {blog && <BlogFilters view={view} query={query} category={category} onFilter={filterPosts} />}
        {pending && !entries.length && (
          <LoadingSkeleton label={`Loading ${listLabel.toLowerCase()}`} className="divide-y divide-slate-100 dark:divide-zinc-800">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="flex items-center justify-between gap-3 py-3">
                <div className="w-3/5 space-y-1.5">
                  <Shimmer className="h-5 w-full" />
                  <Shimmer className="h-4 w-2/3" />
                </div>
                <Shimmer className="h-7 w-20" />
              </div>
            ))}
          </LoadingSkeleton>
        )}
        {!pending && error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <span>{listLabel} could not be loaded.</span>
            <button type="button" onClick={refresh} className="cursor-pointer font-semibold underline">Retry</button>
          </div>
        )}
        {!pending && !error && !entries.length && <p className="text-sm text-slate-600 dark:text-zinc-400">{archive ? 'No deleted pages.' : `No ${listLabel.toLowerCase()} yet.`}</p>}
        {entries.length > 0 && !visibleEntries.length && <p className="text-sm text-slate-600 dark:text-zinc-400">No blog posts match these filters.</p>}
        {visibleEntries.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {visibleEntries.map((page) => {
              const { path, pageTitle, status } = page;
              const title = pageTitle || path;
              const isPublished = !archive && status === 'published';
              return (
                <li key={archive ? page.id : path} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 break-all">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold">{title}</p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_BADGES[status]}`}>
                        {status}
                      </span>
                    </div>
                    {!isPublished ? <span className="font-mono text-xs text-slate-600 dark:text-zinc-400">{path}</span> : (
                      <Link to={path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-xs underline">
                        {path} <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
                      </Link>
                    )}
                    {status === 'scheduled' && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">Publishes <time dateTime={page.publishedAt}>{formatBlogPublishTime(page.publishedAt)}</time></p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {archive ? <>
                      <button type="button" aria-haspopup="dialog" aria-label={`Restore ${title}`} onClick={() => archive.onRestore(page)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800">
                        <RotateCcw aria-hidden="true" className="size-4" /> Restore
                      </button>
                      <PermanentDeleteButton label={title} onClick={() => archive.onPurge(page)} />
                    </> : <>
                    {!blog && <button type="button" aria-label={`Page settings for ${title}`} disabled={creating || Boolean(editing)}
                      onClick={() => { setNotice(null); setEditing(page); }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50 dark:hover:bg-zinc-800"
                    >
                      <Settings aria-hidden="true" className="size-4" />
                      Settings
                    </button>}
                    <Link to={puckEditorSearch(path)} aria-label={`Edit ${title} in Puck`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800">
                      <SquarePen aria-hidden="true" className="size-4" />
                      Edit in Puck
                    </Link>
                    </>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
