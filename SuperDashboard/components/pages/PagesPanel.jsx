import { useState } from 'react';
import { ArrowUpRight, Files, Globe, LayoutDashboard, Plus, Search, SquarePen, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { DASHBOARD_PAGE_GROUPS } from '../../../backend/shared/dashboardPages.js';
import { PUBLIC_PAGE_GROUPS } from '../../../backend/shared/publicPages.js';
import { PORTAL_TRACK_PARAM } from '../../../PTEDashboard/shared/portalContext';
import { puckEditorSearch } from '../../plugins/puck/puckEditorRoute';
import { fetchTrashedPuckPages, restorePuckPage } from '../../plugins/puck/puckPageApi';
import RecycleBinDialog from '../recycle-bin/RecycleBinDialog';
import { recycleButton } from '../recycle-bin/recycleBinStyles';
import ManagedPagesPanel from './ManagedPagesPanel';

const SCOPES = [
  { id: 'public', label: 'Public Website', href: '?view=pages', Icon: Globe },
  { id: 'dashboard', label: 'Dashboard Pages', href: '?view=pages&scope=dashboard', Icon: LayoutDashboard },
  { id: 'landing', label: 'Landing Pages', href: '?view=pages&scope=landing', Icon: Files },
];

function portalPageLink(path, track) {
  return { pathname: path, search: new URLSearchParams({ [PORTAL_TRACK_PARAM]: track }).toString() };
}

function EditPageLink({ title, path, children }) {
  return (
    <Link
      to={puckEditorSearch(path)}
      aria-label={`Edit ${title} in Puck`}
      className="m-1 inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-50 px-2 py-1.5 text-xs font-bold text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-950/60 dark:text-cyan-200"
    >
      <SquarePen aria-hidden="true" className="size-3.5" />
      {children}
    </Link>
  );
}

export default function PagesPanel() {
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [recycleOpen, setRecycleOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const scope = SCOPES.find(({ id }) => id === searchParams.get('scope'))?.id ?? 'public';
  const isLanding = scope === 'landing';
  const isDashboard = scope === 'dashboard';
  const canEdit = scope === 'public';
  const catalog = isDashboard ? DASHBOARD_PAGE_GROUPS : PUBLIC_PAGE_GROUPS;
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = catalog.map(({ label, pages }) => ({
    label,
    pages: pages.filter((page) => {
      const trackLabels = page[2] ? (isDashboard ? 'PTE Academic PTE Core' : 'PTE Core') : '';
      const searchable = [label, ...page, trackLabels].join(' ').toLowerCase();
      return terms.every((term) => searchable.includes(term));
    }),
  })).filter(({ pages }) => pages.length);

  return (
    <section aria-labelledby="site-pages-heading" className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="site-pages-heading" className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">Pages</h1>
        {!isDashboard && <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={recycleButton} aria-haspopup="dialog" onClick={() => setRecycleOpen(true)}>
            <Trash2 aria-hidden="true" className="size-4" /> Recycle Bin
          </button>
          <Link to="?view=pages&scope=landing&new=1" className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-3.5 py-2 text-sm font-bold text-white hover:bg-cyan-800">
            <Plus aria-hidden="true" className="size-4" />
            New page
          </Link>
        </div>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Page categories" className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {SCOPES.map(({ id, label, href, Icon }) => (
            <Link
              key={id}
              to={href}
              aria-current={scope === id ? 'page' : undefined}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-100 aria-[current=page]:bg-cyan-50 aria-[current=page]:text-cyan-800 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:aria-[current=page]:bg-cyan-950/60 dark:aria-[current=page]:text-cyan-200"
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
        {!isLanding && <label className="relative w-full sm:max-w-xs">
          <span className="sr-only">Search pages</span>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500 dark:text-zinc-400" />
          <input
            type="search"
            placeholder="Search by name or URL"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm focus:border-cyan-500 focus:outline-hidden focus:ring-2 focus:ring-cyan-500/25 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-cyan-500"
          />
        </label>}
      </div>

      {isDashboard && <p className="text-sm text-slate-600 dark:text-zinc-400">Dashboard pages are view-only here.</p>}

      {isLanding ? <ManagedPagesPanel creating={searchParams.has('new')} refreshKey={refreshKey} /> : groups.length ? groups.map(({ label, pages }) => (
        <section key={label} aria-label={label} className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold dark:border-zinc-800 sm:px-5">{label}</h2>
          <ul className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4">
            {pages.map(([title, path, corePath]) => (
              <li key={path} className="flex min-w-0 flex-wrap items-center rounded-xl border border-slate-200 dark:border-zinc-800">
                <Link
                  to={isDashboard ? portalPageLink(path, path.startsWith('/v1/core/') ? 'core' : 'academic') : path}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${isDashboard && corePath ? 'PTE Academic ' : ''}${title} in a new tab`}
                  className="group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-3 py-2.5 hover:bg-slate-50 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-600 dark:hover:bg-zinc-800"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-bold group-hover:text-cyan-800 dark:group-hover:text-cyan-300">{title}</span>
                    <span className="mt-0.5 block break-all font-mono text-xs text-slate-500 dark:text-zinc-400">{path}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-slate-500 group-hover:text-cyan-700 dark:text-zinc-400 dark:group-hover:text-cyan-300">
                    {isDashboard && corePath && 'PTE Academic'}
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </span>
                </Link>
                {canEdit && <EditPageLink title={title} path={path}>Edit</EditPageLink>}
                {corePath && (
                  <Link
                    to={isDashboard ? portalPageLink(corePath, 'core') : corePath}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open PTE Core ${title} in a new tab`}
                    title={corePath}
                    className="m-2 inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-cyan-50 px-2 py-1.5 text-xs font-bold text-cyan-800 hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-200 dark:hover:bg-cyan-900"
                  >
                    PTE Core <ArrowUpRight aria-hidden="true" className="size-3" />
                  </Link>
                )}
                {canEdit && corePath && <EditPageLink title={`PTE Core ${title}`} path={corePath}>Edit Core</EditPageLink>}
              </li>
            ))}
          </ul>
        </section>
      )) : (
        <p role="status" className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600 dark:border-zinc-700 dark:text-zinc-300">
          No pages match your search.
        </p>
      )}
      {recycleOpen && <RecycleBinDialog title="Pages" read={fetchTrashedPuckPages} restore={restorePuckPage}
        restoreMessage="The saved content and SEO settings will return to their original URL. Previously published content will be visible again."
        onClose={() => setRecycleOpen(false)} onRestored={() => setRefreshKey((value) => value + 1)} />}
    </section>
  );
}
