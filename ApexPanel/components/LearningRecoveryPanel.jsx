import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock3, FolderLock, RefreshCw, RotateCcw, Search, UserRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoadingNumber, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import LearningRecoveryReview, { RecoveryStatus } from './LearningRecoveryReview';
import { TablePagination, TableViewport } from './PaginatedTable';
import { formatDateTime, UserAvatar } from './UserIdentity';
import { BUTTON, FIELD, MUTED, PRIMARY, useSupportData } from './support/supportUi';
import { SupportError } from './support/SupportDialog';

const views = [
  { id: 'active', label: 'Active', Icon: Clock3 },
  { id: 'restored', label: 'Restored', Icon: CheckCircle2 },
  { id: 'closed', label: 'Closed', Icon: RotateCcw },
];
const cell = 'px-4 py-3 align-middle';

function RecoveryQueue({ params, setParams }) {
  const kind = params.get('type') === 'profile' ? 'profile' : 'learning';
  const view = views.some(item => item.id === params.get('queue')) ? params.get('queue') : 'active';
  const requestedPage = Number(params.get('queuePage'));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 0xffffffff ? requestedPage : 1;
  const pageSize = [10, 20, 50].includes(Number(params.get('queueSize'))) ? Number(params.get('queueSize')) : 20;
  const search = params.get('q') || '';
  const soon = view === 'active' && params.get('soon') === '1';
  const [draft, setDraft] = useState(search);
  const [revision, setRevision] = useState(0);
  const [savedTotals, setSavedTotals] = useState(null);
  const query = new URLSearchParams({ kind, view, page, pageSize, search, soon: soon ? '1' : '' });
  const { data, pending, error } = useSupportData(`/api/learning-data/recovery?${query}`, revision, true);
  const totals = data?.totals ?? (savedTotals?.search === search && savedTotals?.kind === kind ? savedTotals.counts : null);

  useEffect(() => {
    if (data?.totals) setSavedTotals({ search, kind, counts: data.totals });
  }, [data?.totals, search, kind]);

  useEffect(() => setDraft(search), [search]);

  useEffect(() => {
    if (view !== 'active') return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1);
    }, 30_000);
    return () => clearInterval(timer);
  }, [view]);

  function update(values) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, String(value));
      else next.delete(key);
    }
    if (next.toString() !== params.toString()) setParams(next);
  }

  return <section className="space-y-4" aria-labelledby="recovery-heading">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <ApexPanelPageHeading id="recovery-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Recovery</ApexPanelPageHeading>
      <button type="button" className={BUTTON} aria-label="Refresh recovery queue" onClick={() => setRevision(value => value + 1)}>
        <RefreshCw aria-hidden="true" className={`size-4 ${pending ? 'motion-safe:animate-spin' : ''}`} />
        <span className="hidden sm:inline">Refresh</span>
      </button>
    </header>

    <div className="flex flex-wrap gap-2" role="group" aria-label="What to recover">
      <button type="button" aria-pressed={kind === 'profile'} className={kind === 'profile' ? PRIMARY : BUTTON}
        onClick={() => update({ type: 'profile', queue: null, queuePage: null, soon: null })}>
        <UserRound aria-hidden="true" className="size-4" /> Profile
      </button>
      <button type="button" aria-pressed={kind === 'learning'} className={kind === 'learning' ? PRIMARY : BUTTON}
        onClick={() => update({ type: null, queue: null, queuePage: null, soon: null })}>
        <FolderLock aria-hidden="true" className="size-4" /> Learning History
      </button>
    </div>

    <div className="grid grid-cols-3 gap-2 sm:gap-3" role="group" aria-label="Recovery views">
      {views.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={view === id} aria-label={`${label} referrals`}
        className="min-h-20 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-theme-primary/60 aria-pressed:border-theme-primary aria-pressed:bg-theme-accent-soft dark:border-zinc-800 dark:bg-zinc-900 dark:aria-pressed:border-theme-dark-accent"
        onClick={() => update({ queue: id, queuePage: null, soon: null })}>
        <span className="flex items-center gap-1.5 text-xs font-semibold sm:text-sm"><Icon className="size-4 shrink-0" aria-hidden="true" />{label}</span>
        <span className="mt-1 block text-xl font-bold tabular-nums"><LoadingNumber loading={!totals && pending} value={totals?.[id]} className="h-5 w-8" /></span>
      </button>)}
    </div>

    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <form className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 sm:p-4 dark:border-zinc-800"
        onSubmit={event => { event.preventDefault(); update({ q: draft.trim(), queuePage: null }); }}>
        <label className="relative min-w-48 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-3.5 size-4 text-slate-500" />
          <input type="search" aria-label="Search recovery referrals" placeholder="Name, email, account # or case #"
            value={draft} onChange={event => { setDraft(event.target.value); if (!event.target.value && search) update({ q: null, queuePage: null }); }}
            maxLength={120} className={`${FIELD} mt-0 ps-9`} />
        </label>
        <button type="submit" className={BUTTON} aria-label="Search recovery referrals"><Search className="size-4 sm:hidden" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span></button>
        {view === 'active' && <button type="button" className={soon ? PRIMARY : BUTTON} aria-pressed={soon}
          onClick={() => update({ soon: soon ? null : '1', queuePage: null })}>Due in 24h
          <span className="min-w-4 tabular-nums"><LoadingNumber loading={!totals && pending} value={totals?.soon} className="h-3 w-4" /></span>
        </button>}
      </form>
      {error && <div className="p-3"><SupportError>{error.message}</SupportError></div>}
      <TableViewport label={`${view} recovery referrals`} fitContent loading={pending && !data}>
        <table className="w-full table-fixed text-left text-sm" aria-busy={pending}>
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs dark:bg-zinc-800">
            <tr><th scope="col" className={cell}>Student</th><th scope="col" className={`${cell} hidden @lg:table-cell`}>Referral reason</th>
              <th scope="col" className={`${cell} hidden w-44 @xl:table-cell`}>Recovery deadline</th>
              <th scope="col" className={`${cell} hidden w-28 @md:table-cell`}>Status</th>
              <th scope="col" className="w-16 @md:w-28"><span className="sr-only">Review</span></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {!data && pending ? <TableRowsSkeleton cells={['h-8 w-4/5', 'h-4 w-4/5', 'h-4 w-24', 'h-5 w-16', 'h-8 w-12']}
              columnClassNames={['', 'hidden @lg:table-cell', 'hidden @xl:table-cell', 'hidden @md:table-cell']} /> : data?.items.map(row => {
              const next = new URLSearchParams(params);
              next.set('review', row.resetId);
              return <tr key={row.resetId} className="hover:bg-slate-50 dark:hover:bg-zinc-800/60">
                <th scope="row" className={`${cell} font-normal`}>
                  <div className="flex min-w-0 items-start gap-2.5">
                    <UserAvatar account={row} className="size-8 text-xs" />
                    <div className="min-w-0">
                      <p className="break-words font-semibold">{row.name}</p>
                      {row.email && <p className="break-all text-xs text-slate-600 dark:text-zinc-400">{row.email}</p>}
                      <p className="mt-1 text-xs text-slate-600 @lg:hidden dark:text-zinc-400">{row.caseId ? `Case #${row.caseId}` : `Deletion #${row.resetId}`}</p>
                      <div className="mt-1 @md:hidden"><RecoveryStatus record={row} /></div>
                    </div>
                  </div>
                </th>
                <td className={`${cell} hidden @lg:table-cell`}><p className="text-xs font-semibold">{row.caseId ? `Case #${row.caseId}` : 'Profile purged'}</p>
                  <p className="line-clamp-2 break-words">{row.reason}</p></td>
                <td className={`${cell} hidden tabular-nums @xl:table-cell`}>{formatDateTime(row.deadline)}</td>
                <td className={`${cell} hidden @md:table-cell`}><RecoveryStatus record={row} /></td>
                <td className="px-2"><Link to={`?${next}`} className={BUTTON} aria-label={`Review ${row.name}`}>
                  <span className="hidden @md:inline">Review</span><ArrowUpRight aria-hidden="true" className="size-4" /></Link></td>
              </tr>;
            })}
          </tbody>
        </table>
      </TableViewport>
      {data && !data.items.length && <div className="px-4 py-9 text-center">
        <p className="font-semibold">No matching referrals</p>
        {!search && !soon && view === 'active' && <p className={MUTED}>Eligible referrals from Support appear here.</p>}
      </div>}
      <TablePagination label="Recovery pages" itemName="referral" data={data} page={data?.page ?? page} pageSize={pageSize}
        loading={pending} error={error} onPageChange={value => update({ queuePage: value })}
        onPageSizeChange={size => update({ queueSize: size, queuePage: null })} />
    </div>
  </section>;
}

export default function LearningRecoveryPanel({ canSeeBilling }) {
  const [params, setParams] = useSearchParams();
  const resetId = params.get('review');
  if (resetId && /^\d{1,20}$/.test(resetId)) return <LearningRecoveryReview key={resetId} resetId={resetId} canSeeBilling={canSeeBilling} />;
  return <RecoveryQueue params={params} setParams={setParams} />;
}
