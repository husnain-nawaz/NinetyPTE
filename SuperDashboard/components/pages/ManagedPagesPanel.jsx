import { useState } from 'react';
import { ArrowUpRight, Settings, SquarePen } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getBlogPagePath, getLandingPagePath } from '../../../backend/shared/cmsPages.js';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { puckEditorSearch } from '../../plugins/puck/puckEditorRoute';
import { updateLocalLandingDraft } from '../../plugins/puck/puckDraftStorage';
import usePublishedPuckPages from '../../plugins/puck/usePublishedPuckPages';
import ManagedPageDetailsForm from './ManagedPageDetailsForm';

export default function ManagedPagesPanel({ creating, kind = 'landing' }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const { pages, pending, error, refresh } = usePublishedPuckPages({ includeDrafts: true });
  const blog = kind === 'blog';
  const listHref = blog ? '?view=blog' : '?view=pages&scope=landing';
  const matchPath = blog ? getBlogPagePath : getLandingPagePath;
  const entries = pages.filter(({ path }) => matchPath(path));
  const listLabel = blog ? 'Blog posts' : 'Custom public pages';

  function saveSettings(saved) {
    const movedDraft = updateLocalLandingDraft(editing.path, saved);
    setNotice(movedDraft ? { text: 'Page settings saved.' } : { error: true, text: 'Page settings saved. The local Puck draft could not be moved in this browser.' });
    setEditing(null);
    refresh();
  }

  return (
    <div className="space-y-5">
      {creating ? (
        <ManagedPageDetailsForm kind={kind} key="new" onCancel={() => navigate(listHref, { replace: true })} onSave={({ path }) => navigate(puckEditorSearch(path), { replace: true })} />
      ) : editing && <ManagedPageDetailsForm key={editing.path} page={editing} onSave={saveSettings} onCancel={() => setEditing(null)} />}

      {notice && <p role={notice.error ? 'alert' : 'status'} className="text-sm">{notice.text}</p>}
      <section aria-labelledby="managed-pages-list" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <h2 id="managed-pages-list" className="text-sm font-bold">{listLabel}</h2>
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
        {!pending && !error && !entries.length && <p className="text-sm text-slate-600 dark:text-zinc-400">No {listLabel.toLowerCase()} yet.</p>}
        {entries.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {entries.map((page) => {
              const { path, pageTitle, status } = page;
              const title = pageTitle || path;
              const draft = status === 'draft';
              return (
                <li key={path} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 break-all">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold">{title}</p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${draft ? 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'}`}>
                        {draft ? 'Draft' : 'Published'}
                      </span>
                    </div>
                    {draft ? <span className="font-mono text-xs text-slate-600 dark:text-zinc-400">{path}</span> : (
                      <Link to={path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-xs underline">
                        {path} <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
                      </Link>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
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
