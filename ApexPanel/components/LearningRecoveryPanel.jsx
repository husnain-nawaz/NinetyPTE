import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock3, FolderLock, RefreshCw, RotateCcw, Search, UserRound, Users, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoadingNumber, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { formatCalendarRange, formatUtcTimestamp } from './adminCalendarDates';
import AdminDateSort from './AdminDateSort';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import LearningRecoveryReview, { RecoveryStatus } from './LearningRecoveryReview';
import { TablePagination, TableViewport } from './PaginatedTable';
import RecoveryUsersTable from './RecoveryUsersTable';
import { UserAvatar } from './UserIdentity';
import { BUTTON, FIELD, MUTED, PRIMARY, useSupportData } from './support/supportUi';
import { SupportError } from './support/SupportDialog';

const views = [
  { id: 'active', label: 'Active', dateLabel: 'Recovery deadline', defaultSort: 'oldest', Icon: Clock3 },
  { id: 'restored', label: 'Restored', dateLabel: 'Restored date', defaultSort: 'newest', Icon: CheckCircle2 },
  { id: 'closed', label: 'Closed', dateLabel: 'Closed date', defaultSort: 'newest', Icon: RotateCcw },
];
const cell = 'px-4 py-3 align-middle';

function RecoveryQueue({ params, setParams }) {
  const showingUsers = params.get('recoveryList') === 'users';
  const kind = params.get('type') === 'profile' ? 'profile' : 'learning';
  const selectedView = views.find(item => item.id === params.get('queue')) ?? views[0];
  const { id: view } = selectedView;
  const dateLabel = showingUsers ? 'Request date' : selectedView.dateLabel;
  const defaultSort = showingUsers ? 'newest' : selectedView.defaultSort;
  const action = ['profile', 'learning'].includes(params.get('recoveryAction')) ? params.get('recoveryAction') : 'all';
  const requestedPage = Number(params.get('queuePage'));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 0xffffffff ? requestedPage : 1;
  const pageSize = [10, 20, 50].includes(Number(params.get('queueSize'))) ? Number(params.get('queueSize')) : 20;
  const search = params.get('q') || '';
  const dateFrom = params.get('dateFrom') || '';
  const dateThrough = params.get('dateThrough') || '';
  const sort = ['newest', 'oldest'].includes(params.get('sort')) ? params.get('sort') : defaultSort;
  const hasDateRange = Boolean(dateFrom || dateThrough);
  const rangeLabel = formatCalendarRange(dateFrom, dateThrough);
  const [draft, setDraft] = useState(search);
  const [revision, setRevision] = useState(0);
  const [savedTotals, setSavedTotals] = useState(null);
  const countScope = new URLSearchParams({ kind, search, dateFrom, dateThrough }).toString();
  const query = new URLSearchParams({ page, pageSize, search, sort, dateFrom, dateThrough,
    ...(showingUsers ? { kind: action } : { kind, view }),
  });
  const path = showingUsers ? '/api/learning-data/recovery/users' : '/api/learning-data/recovery';
  const { data, pending, error } = useSupportData(`${path}?${query}`, revision, true);
  const totals = data?.totals ?? (savedTotals?.scope === countScope ? savedTotals.counts : null);
  const searchLabel = showingUsers ? 'Search recovery users' : 'Search recovery referrals';

  useEffect(() => {
    if (data?.totals) setSavedTotals({ scope: countScope, counts: data.totals });
  }, [data?.totals, countScope]);

  useEffect(() => setDraft(search), [search]);

  useEffect(() => {
    if (!showingUsers && view !== 'active') return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1);
    }, 30_000);
    return () => clearInterval(timer);
  }, [showingUsers, view]);

  function update(values) {
    const next = new URLSearchParams(params);
    next.delete('soon');
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, String(value));
      else next.delete(key);
    }
    if (next.toString() !== params.toString()) setParams(next);
  }

  function showQueue(type) {
    if (!showingUsers && type === kind) return;
    update({ type: type === 'profile' ? type : null, recoveryList: null, queue: null, queuePage: null, sort: null,
      ...(showingUsers && { dateFrom: null, dateThrough: null }),
    });
  }

  return <section className="space-y-4" aria-labelledby="recovery-heading">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <ApexPanelPageHeading id="recovery-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Recovery</ApexPanelPageHeading>
      <button type="button" className={BUTTON} aria-label={showingUsers ? 'Refresh recovery users' : 'Refresh recovery queue'} onClick={() => setRevision(value => value + 1)}>
        <RefreshCw aria-hidden="true" className={`size-4 ${pending ? 'motion-safe:animate-spin' : ''}`} />
        <span className="hidden sm:inline">Refresh</span>
      </button>
    </header>

    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Recovery sections">
      <button type="button" aria-pressed={!showingUsers && kind === 'profile'} className={!showingUsers && kind === 'profile' ? PRIMARY : BUTTON}
        onClick={() => showQueue('profile')}>
        <UserRound aria-hidden="true" className="size-4" /> Profile
      </button>
      <button type="button" aria-pressed={!showingUsers && kind === 'learning'} className={!showingUsers && kind === 'learning' ? PRIMARY : BUTTON}
        onClick={() => showQueue('learning')}>
        <FolderLock aria-hidden="true" className="size-4" /> Learning History
      </button>
      <button type="button" aria-pressed={showingUsers} className={showingUsers ? PRIMARY : BUTTON}
        onClick={() => { if (!showingUsers) update({ recoveryList: 'users', queuePage: null, sort: null, dateFrom: null, dateThrough: null }); }}>
        <Users aria-hidden="true" className="size-4" /> Users
      </button>
    </div>

    {!showingUsers && <div className="grid grid-cols-3 gap-2 sm:gap-3" role="group" aria-label="Recovery views">
      {views.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={view === id} aria-label={`${label} referrals`}
        className="min-h-20 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-theme-primary/60 aria-pressed:border-theme-primary aria-pressed:bg-theme-accent-soft dark:border-zinc-800 dark:bg-zinc-900 dark:aria-pressed:border-theme-dark-accent"
        onClick={() => { if (id !== view) update({ queue: id, queuePage: null, sort: null }); }}>
        <span className="flex items-center gap-1.5 text-xs font-semibold sm:text-sm"><Icon className="size-4 shrink-0" aria-hidden="true" />{label}</span>
        <span className="mt-1 block text-xl font-bold tabular-nums"><LoadingNumber loading={!totals && pending} value={totals?.[id]} className="h-5 w-8" /></span>
      </button>)}
    </div>}

    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <form className={`flex items-center gap-2 border-b border-slate-200 p-3 sm:p-4 dark:border-zinc-800 ${showingUsers ? 'flex-wrap sm:flex-nowrap' : ''}`}
        onSubmit={event => { event.preventDefault(); update({ q: draft.trim(), queuePage: null }); }}>
        <label className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <input type="search" aria-label={searchLabel} placeholder="Name, email, account # or case #"
            value={draft} onChange={event => { setDraft(event.target.value); if (!event.target.value && search) update({ q: null, queuePage: null }); }}
            maxLength={120} className={`${FIELD} mt-0 ps-9`} />
        </label>
        <button type="submit" className={`${BUTTON} shrink-0 max-sm:size-11 max-sm:p-0`} aria-label={searchLabel}><Search className="size-4 sm:hidden" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span></button>
        {showingUsers && <select aria-label="Filter latest recovery action" className={`${FIELD} order-last mt-0! shrink-0 sm:order-none sm:w-44`}
          value={action} onChange={event => update({ recoveryAction: event.target.value === 'all' ? null : event.target.value, queuePage: null })}>
          <option value="all">All actions</option>
          <option value="profile">Profile deletion</option>
          <option value="learning">Learning history reset</option>
        </select>}
        <div role="group" aria-label="Recovery date filters" className="flex shrink-0 items-center gap-2">
          <AdminDateSort key={showingUsers ? 'users' : `${kind}:${view}`} className="size-11" sortLabel={`Sort by ${dateLabel.toLowerCase()}`}
            calendarTitle={`${dateLabel} (UTC)`} dateOrder={sort} dateFrom={dateFrom} dateThrough={dateThrough}
            onToggleOrder={() => update({ sort: sort === 'oldest' ? 'newest' : 'oldest', queuePage: null })}
            onRangeChange={(from, through) => update({ dateFrom: from, dateThrough: through, queuePage: null })} />
          {hasDateRange && <button type="button" className={`${BUTTON} max-sm:size-11 max-sm:p-0`}
            aria-label="Clear recovery dates" title="Clear recovery dates"
            onClick={() => update({ dateFrom: null, dateThrough: null, queuePage: null })}>
            <span className="hidden max-w-44 truncate sm:inline">{rangeLabel}</span><X aria-hidden="true" className="size-4 shrink-0" />
          </button>}
        </div>
      </form>
      {error && <div className="p-3"><SupportError>{error.message}</SupportError></div>}
      {showingUsers ? <RecoveryUsersTable data={data} pending={pending} sort={sort} params={params} /> :
      <TableViewport label={`${view} recovery referrals`} fitContent loading={pending && !data}
        className="flex h-[clamp(17rem,40svh,27rem)] flex-col">
        <table className="w-full shrink-0 table-fixed text-left text-sm" aria-busy={pending}>
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs dark:bg-zinc-800">
            <tr><th scope="col" className={cell}>Student</th><th scope="col" className={`${cell} hidden @lg:table-cell`}>Referral reason</th>
              <th scope="col" aria-sort={sort === 'oldest' ? 'ascending' : 'descending'}
                className={`${cell} hidden w-48 @xl:table-cell`}>{dateLabel}</th>
              <th scope="col" className={`${cell} hidden w-28 @md:table-cell`}>Status</th>
              <th scope="col" className="w-16 @md:w-28"><span className="sr-only">Review</span></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {!data && pending ? <TableRowsSkeleton cells={['h-8 w-4/5', 'h-4 w-4/5', 'h-4 w-24', 'h-5 w-16', 'h-8 w-12']}
              columnClassNames={['', 'hidden @lg:table-cell', 'hidden @xl:table-cell', 'hidden @md:table-cell']} /> : data?.items.map(row => {
              const date = row.queueDate;
              const dateText = formatUtcTimestamp(date);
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
                      {dateText && <time dateTime={date} className="mt-1 block text-xs text-slate-600 @xl:hidden dark:text-zinc-400">
                        {dateLabel} · {dateText}
                      </time>}
                      <div className="mt-1 @md:hidden"><RecoveryStatus record={row} /></div>
                    </div>
                  </div>
                </th>
                <td className={`${cell} hidden @lg:table-cell`}><p className="text-xs font-semibold">{row.caseId ? `Case #${row.caseId}` : 'Profile purged'}</p>
                  <p className="line-clamp-2 break-words">{row.reason}</p></td>
                <td className={`${cell} hidden tabular-nums @xl:table-cell`}>{dateText ? <time dateTime={date}>{dateText}</time> : '—'}</td>
                <td className={`${cell} hidden @md:table-cell`}><RecoveryStatus record={row} /></td>
                <td className="px-2"><Link to={`?${next}`} className={BUTTON} aria-label={`Review ${row.name}`}>
                  <span className="hidden @md:inline">Review</span><ArrowUpRight aria-hidden="true" className="size-4" /></Link></td>
              </tr>;
            })}
          </tbody>
        </table>
        {data && !data.items.length && <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
          <p className="font-semibold">No matching referrals</p>
          {!search && !hasDateRange && view === 'active' && <p className={MUTED}>Open Support cases manually referred for {kind === 'profile' ? 'Profile' : 'Learning History'} recovery appear here.</p>}
        </div>}
      </TableViewport>}
      <TablePagination label={showingUsers ? 'Recovery user pages' : 'Recovery pages'} itemName={showingUsers ? 'user' : 'referral'}
        data={data} page={data?.page ?? page} pageSize={pageSize}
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
