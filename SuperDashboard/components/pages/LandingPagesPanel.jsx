import { useState } from 'react';
import { ArrowUpRight, Settings, SquarePen } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getLandingPagePath } from '../../../backend/shared/cmsPages.js';
import { puckEditorSearch } from '../../plugins/puck/puckEditorRoute';
import { updateLocalLandingDraft } from '../../plugins/puck/puckDraftStorage';
import usePublishedPuckPages from '../../plugins/puck/usePublishedPuckPages';
import LandingPageDetailsForm from './LandingPageDetailsForm';

const LIST_HREF = '?view=pages&scope=landing';

export default function LandingPagesPanel({ creating }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const { pages, pending, error, refresh } = usePublishedPuckPages({ includeDrafts: true });
  const landingPages = pages.filter(({ path }) => getLandingPagePath(path));

  function saveSettings(saved) {
    const movedDraft = updateLocalLandingDraft(editing.path, saved);
    setNotice(movedDraft ? { text: 'Page settings saved.' } : { error: true, text: 'Page settings saved. The local Puck draft could not be moved in this browser.' });
    setEditing(null);
    refresh();
  }

  return (
    <div className="space-y-5">
      {creating ? (
        <LandingPageDetailsForm key="new" onCancel={() => navigate(LIST_HREF, { replace: true })} onSave={({ path }) => navigate(puckEditorSearch(path), { replace: true })} />
      ) : editing && <LandingPageDetailsForm key={editing.path} page={editing} onSave={saveSettings} onCancel={() => setEditing(null)} />}

      {notice && <p role={notice.error ? 'alert' : 'status'} className="text-sm">{notice.text}</p>}
      <section aria-labelledby="landing-pages-list" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <h2 id="landing-pages-list" className="text-sm font-bold">Custom public pages</h2>
        {pending && <p role="status" className="text-sm">Loading public pages…</p>}
        {!pending && error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <span>Public pages could not be loaded.</span>
            <button type="button" onClick={refresh} className="cursor-pointer font-semibold underline">Retry</button>
          </div>
        )}
        {!pending && !error && !landingPages.length && <p className="text-sm text-slate-600 dark:text-zinc-400">No custom public pages yet.</p>}
        {landingPages.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {landingPages.map((page) => {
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
                    <button type="button" aria-label={`Page settings for ${title}`} disabled={creating || Boolean(editing)}
                      onClick={() => { setNotice(null); setEditing(page); }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50 dark:hover:bg-zinc-800"
                    >
                      <Settings aria-hidden="true" className="size-4" />
                      Settings
                    </button>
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
