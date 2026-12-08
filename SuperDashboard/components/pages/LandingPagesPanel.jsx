import { useState } from 'react';
import { ArrowUpRight, Plus, SquarePen } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getLandingPagePath, LANDING_PAGE_PREFIX, LANDING_SLUG_MAX_LENGTH, LANDING_SLUG_PATTERN } from '../../../backend/shared/cmsPages.js';
import { puckEditorSearch } from '../../plugins/puck/puckEditorRoute';
import usePublishedPuckPages from '../../plugins/puck/usePublishedPuckPages';

export default function LandingPagesPanel() {
  const navigate = useNavigate();
  const [slug, setSlug] = useState('');
  const { pages, pending, error, refresh } = usePublishedPuckPages();
  const landingPages = pages.filter(({ path }) => getLandingPagePath(path));

  function openEditor(event) {
    event.preventDefault();
    const path = getLandingPagePath(`${LANDING_PAGE_PREFIX}${slug}`);
    if (path) navigate(puckEditorSearch(path));
  }

  return (
    <div className="space-y-5">
      <form onSubmit={openEditor} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <h2 className="text-sm font-bold">Create a landing page</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="w-full max-w-md text-sm font-semibold">
            Page address
            <span className="mt-1 flex items-center rounded-lg border border-slate-300 focus-within:ring-2 focus-within:ring-cyan-500 dark:border-zinc-700">
              <span className="shrink-0 pl-3 font-mono text-xs text-slate-500 dark:text-zinc-400">{LANDING_PAGE_PREFIX}</span>
              <input
                type="text"
                required
                pattern={LANDING_SLUG_PATTERN}
                maxLength={LANDING_SLUG_MAX_LENGTH}
                value={slug}
                onChange={(event) => setSlug(event.target.value.toLowerCase())}
                placeholder="pte-prep-offer"
                aria-describedby="landing-address-help"
                className="min-w-0 flex-1 rounded-lg bg-transparent py-2 pr-3 pl-1 font-mono text-sm outline-none"
              />
            </span>
          </label>
          <button type="submit" className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-700 px-3 py-2 text-sm font-bold text-white hover:bg-cyan-800">
            <Plus aria-hidden="true" className="size-4" />
            Open editor
          </button>
        </div>
        <p id="landing-address-help" className="text-xs text-slate-600 dark:text-zinc-400">Use letters, numbers and hyphens. Enter an existing address to reopen its page or local draft.</p>
      </form>

      <section aria-labelledby="published-landing-pages" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <h2 id="published-landing-pages" className="text-sm font-bold">Published landing pages</h2>
        {pending && <p role="status" className="text-sm">Loading landing pages…</p>}
        {!pending && error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <span>Landing pages could not be loaded.</span>
            <button type="button" onClick={refresh} className="cursor-pointer font-semibold underline">Retry</button>
          </div>
        )}
        {!pending && !error && !landingPages.length && <p className="text-sm text-slate-600 dark:text-zinc-400">No landing pages have been published yet.</p>}
        {landingPages.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {landingPages.map(({ path, pageTitle }) => (
              <li key={path} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0 break-all">
                  {pageTitle && <p className="font-bold">{pageTitle}</p>}
                  <Link to={path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-xs underline">
                    {path} <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
                  </Link>
                </div>
                <Link to={puckEditorSearch(path)} aria-label={`Edit ${pageTitle || path}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800">
                  <SquarePen aria-hidden="true" className="size-4" />
                  Edit
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
