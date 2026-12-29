import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { formatAccountNumber } from '../../backend/shared/accountNumber.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { fetchAdminUsers } from '../services/apexPanelApi';
import { LoadingNumber, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { TablePagination, TableViewport } from './PaginatedTable';
import UserRolesDialog from './UserRolesDialog';
import { formatDateTime, ModerationBadges, PlanBadge, UserAvatar, UserRoleBadge } from './UserIdentity';
import UserAccountProfile from './UserAccountProfile';
import UserActivityChart from './UserActivityChart';

const DIRECTORY_VIEW_STATE = 'ninetypteUsersDirectory';

const DEFAULT_FILTERS = {
  search: '',
  activity: 'all',
  role: 'all',
  provider: 'all',
  sort: 'recent_login',
  pageSize: 10,
  scope: 'active',
  status: 'all',
  segment: '',
};

const ACCOUNT_LISTS = [
  ['active', 'Current users'],
  ['flagged', 'Flagged users'],
  ['deleted', 'Deleted users'],
];

function examTrack(learning) {
  if (!learning) return 'Unavailable';
  if (learning.tracks.length > 1) return 'Both';
  if (learning.tracks.includes('core')) return 'PTE Core';
  if (learning.tracks.includes('academic')) return 'PTE Academic';
  return 'No practice yet';
}

export default function UsersDirectoryPanel({ darkMode, canManageRoles, canSeeBilling, canSeeLearningContent, canReviewMocks, canSeeSupport, canSeeReferrals, canRecoverLearning }) {
  const { key } = useLocation();
  const [searchParams] = useSearchParams();
  const accountId = searchParams.get('account');
  const [filters, setFilters] = useState(() => ({ ...DEFAULT_FILTERS, ...window.history.state?.[DIRECTORY_VIEW_STATE]?.filters }));
  const [pageNumber, setPageNumber] = useState(() => window.history.state?.[DIRECTORY_VIEW_STATE]?.pageNumber || 1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [roleUser, setRoleUser] = useState(null);
  const [roleNotice, setRoleNotice] = useState('');
  const requestRef = useRef(null);
  const scope = canManageRoles ? filters.scope : 'active';
  const deleted = scope === 'deleted';
  const flagged = scope === 'flagged';
  const currentList = !deleted && !flagged;
  const listLabel = deleted ? 'Deleted users' : flagged ? 'Flagged users' : 'Users';
  const segment = currentList && (canSeeBilling || filters.segment === 'no-practice') ? filters.segment : '';
  const showPlan = canSeeBilling && !deleted;

  useLayoutEffect(() => {
    try {
      window.history.replaceState({ ...window.history.state, [DIRECTORY_VIEW_STATE]: { filters, pageNumber } }, '');
    } catch {
      // The directory can still be used when history state cannot be saved.
    }
  }, [filters, key, pageNumber]);

  useEffect(() => {
    if (accountId !== null) return;
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = setTimeout(() => {
      fetchAdminUsers({
        ...filters,
        scope: deleted ? 'deleted' : 'active',
        activity: flagged ? 'all' : filters.activity,
        status: flagged ? 'flagged' : filters.status,
        segment,
        search: filters.search.trim(),
        page: pageNumber,
        signal: controller.signal,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            setData(result);
            setError('');
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setError(err.message || 'Unable to load users right now.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [accountId, deleted, filters, flagged, pageNumber, refreshVersion, segment]);

  const requestPage = (nextPage) => {
    requestRef.current?.abort();
    setLoading(true);
    setError('');
    setPageNumber(nextPage);
    setRefreshVersion((v) => v + 1);
  };

  const changeFilters = useCallback((changes) => {
    requestRef.current?.abort();
    setLoading(true);
    setError('');
    setFilters((prev) => ({ ...prev, ...changes }));
    setPageNumber(1);
  }, []);

  const selectActivity = useCallback((activity) => {
    if (!currentList || activity !== filters.activity) changeFilters({ activity, scope: 'active' });
  }, [changeFilters, currentList, filters.activity]);

  const clearFilters = () => {
    changeFilters({
      ...DEFAULT_FILTERS,
      pageSize: filters.pageSize,
      scope: filters.scope,
    });
  };

  const currentPage = loading || error ? pageNumber : data?.page || pageNumber;
  const items = data?.items || [];
  const initialLoading = loading && !data;
  const summary = data?.summary || {};
  const hasActiveFilters = Boolean(
    filters.search ||
      (currentList && filters.activity !== DEFAULT_FILTERS.activity) ||
      filters.role !== 'all' ||
      filters.provider !== 'all' ||
      segment ||
      (currentList && filters.status !== 'all') ||
      filters.sort !== DEFAULT_FILTERS.sort
  );

  function openRoleManager(account) {
    setRoleNotice('');
    setRoleUser(account);
  }

  function refreshDirectory() {
    setLoading(true);
    setError('');
    setRefreshVersion((version) => version + 1);
  }

  if (accountId !== null) return <UserAccountProfile key={accountId} accountId={accountId}
    searchParams={searchParams} canSeeBilling={canSeeBilling} canSeeLearningContent={canSeeLearningContent}
    canReviewMocks={canReviewMocks} canSeeSupport={canSeeSupport} canSeeReferrals={canSeeReferrals}
    canManageRoles={canManageRoles} canRecoverLearning={canRecoverLearning} onDirectoryChanged={refreshDirectory} />;

  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c]'
    : 'rounded-2xl border border-slate-200 bg-white';
  const controlClass = darkMode
    ? 'rounded-xl border border-zinc-700 bg-[#0d0f12] px-3 py-2 text-xs font-medium text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none'
    : 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none';

  return (
    <section aria-labelledby="users-directory-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-cyan-500/15 text-cyan-500 text-[10px] font-black uppercase tracking-wider">
            <Users className="size-3" />
            Accounts Directory
          </span>
          <ApexPanelPageHeading
            id="users-directory-heading"
            className={`mt-1 text-2xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}
          >
            Users
          </ApexPanelPageHeading>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Find student and staff accounts and review their learning activity and account details.
          </p>
        </div>

        <button
          type="button"
          onClick={() => requestPage(currentPage)}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            darkMode
              ? 'border-zinc-700 bg-[#14171c] text-zinc-200 hover:border-cyan-400'
              : 'border-slate-300 bg-white text-slate-700 hover:border-cyan-500'
          }`}
        >
          <RefreshCw aria-hidden="true" className="size-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="@container">
        <div className="grid gap-3 @min-[640px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <dl aria-label="Account summary" className="grid grid-cols-2 grid-rows-2 gap-3">
            {[
              { label: 'Current accounts', value: summary.totalUsers, Icon: Users, accent: 'text-theme-primary bg-theme-accent-soft dark:bg-theme-dark-accent/15 dark:text-theme-dark-accent' },
              { label: 'Ever signed in', value: summary.loggedInUsers, Icon: UserCheck, accent: 'text-emerald-700 bg-emerald-500/10 dark:text-emerald-300' },
              { label: 'Signed in last 24h', value: summary.activeLast24h, Icon: Clock, accent: 'text-amber-700 bg-amber-500/10 dark:text-amber-300' },
              { label: 'Students', value: summary.students, Icon: ShieldCheck, accent: 'text-violet-700 bg-violet-500/10 dark:text-violet-300' },
            ].map(({ label, value, Icon, accent }) => (
              <div key={label} className={`${cardClass} flex min-h-20 min-w-0 flex-col justify-between gap-1 px-3 py-2.5 shadow-xs sm:px-4`}>
                <dt className="text-xs leading-tight font-semibold text-slate-600 dark:text-zinc-400">{label}</dt>
                <dd className="flex min-w-0 items-center justify-between gap-1.5">
                  <span className="min-w-0 text-xl leading-none font-black tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
                    <LoadingNumber loading={initialLoading} value={value?.toLocaleString()} fallback="Unavailable" className="w-12 max-w-full" />
                  </span>
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${accent}`}>
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <UserActivityChart
            cardClass={cardClass}
            summary={data?.summary}
            activity={currentList ? filters.activity : null}
            onSelectActivity={selectActivity}
            loading={initialLoading}
            stale={Boolean(error && data?.summary)}
          />
        </div>
      </div>

      {/* Search & Filters */}
      <div className={`${cardClass} p-4 space-y-3 shadow-xs`}>
        {canManageRoles && (
          <div role="group" aria-label="Account lists" className="flex flex-wrap gap-2">
            {ACCOUNT_LISTS.map(([list, label]) => (
              <button
                key={list} type="button" aria-pressed={list === scope}
                onClick={() => { if (list !== scope) changeFilters({ scope: list, status: 'all', segment: '' }); }}
                className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold aria-pressed:border-cyan-500 aria-pressed:bg-cyan-500/10 aria-pressed:text-cyan-800 dark:border-zinc-700 dark:aria-pressed:text-cyan-300"
              >{label}</button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="relative block basis-52 flex-1">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search users by name, email, phone, or account number"
              placeholder="Name, email, phone, or account #"
              value={filters.search}
              maxLength={120}
              onChange={(event) => changeFilters({ search: event.target.value })}
              className={`${controlClass} w-full pl-9`}
            />
          </label>

          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold disabled:cursor-default disabled:opacity-50 ${
              darkMode
                ? 'border-zinc-700 text-zinc-300 enabled:hover:bg-zinc-800'
                : 'border-slate-300 text-slate-700 enabled:hover:bg-slate-100'
            }`}
          >
            Reset Filters
          </button>
        </div>

        <div role="group" aria-label="Filter by role" className="flex flex-wrap gap-2">
          {[['all', 'All roles'], ['student', 'Students'], ['staff', 'Staff'], ['superadmin', 'Administrators']].map(([role, label]) => (
            <button key={role} type="button" aria-pressed={filters.role === role}
              onClick={() => { if (filters.role !== role) changeFilters({ role }); }}
              className="cursor-pointer rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold aria-pressed:border-cyan-500 aria-pressed:bg-cyan-500/10 aria-pressed:text-cyan-800 dark:border-zinc-700 dark:aria-pressed:text-cyan-300">
              {label}
            </button>
          ))}
        </div>
        <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${!currentList ? 'lg:grid-cols-2' : canManageRoles ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
          {currentList && <select
            aria-label="Filter by login activity"
            value={filters.activity}
            onChange={(event) => selectActivity(event.target.value)}
            className={controlClass}
          >
            <option value="all">All Current Accounts</option>
            <option value="logged_in">Ever Signed In</option>
            <option value="24h">Signed In Last 24 Hours</option>
            <option value="7d">Signed In Last 7 Days</option>
            <option value="30d">Signed In Last 30 Days</option>
          </select>}

          {currentList && <select aria-label="Support filter" value={segment} onChange={(event) => changeFilters({ segment: event.target.value })} className={controlClass}>
            <option value="">All Support Statuses</option>
            <option value="no-practice">No Practice Yet</option>
            {canSeeBilling && <option value="plan-expiring">Plan Expiring in 7 Days</option>}
            {canSeeBilling && <option value="payment-pending">Payment Pending</option>}
          </select>}
          {canManageRoles && currentList && (
            <select aria-label="Filter by moderation status" value={filters.status} onChange={(event) => changeFilters({ status: event.target.value })} className={controlClass}>
              <option value="all">All Moderation Statuses</option>
              <option value="flagged">Flagged Accounts</option>
              <option value="restricted">Restricted Accounts</option>
            </select>
          )}

          <select
            aria-label="Filter by sign-in method"
            value={filters.provider}
            onChange={(event) => changeFilters({ provider: event.target.value })}
            className={controlClass}
          >
            <option value="all">All Sign-In Methods</option>
            <option value="local">Email / Password</option>
            <option value="google">Google</option>
            <option value="both">Email + Google</option>
          </select>

          <select
            aria-label="Sort users"
            value={filters.sort}
            onChange={(event) => changeFilters({ sort: event.target.value })}
            className={controlClass}
          >
            <option value="recent_login">Last Logged In (Newest)</option>
            <option value="newest">Joined (Newest)</option>
            <option value="oldest">Joined (Oldest)</option>
            <option value="name_asc">Name (A–Z)</option>
          </select>
        </div>
        {segment === 'no-practice' && <p className="text-xs text-slate-600 dark:text-zinc-400">Shows accounts with no saved practice attempts.</p>}
      </div>

      {/* Users Table */}
      {roleNotice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{roleNotice}</p>}
      {!loading && !error && data?.unavailable?.length > 0 && <p role="status" className="text-xs text-amber-800 dark:text-amber-300">
        {data.unavailable.map((section) => section === 'learning' ? 'Learning summaries' : 'Plan statuses').join(' and ')} unavailable.
      </p>}
      <div className={`${cardClass} overflow-hidden shadow-xs`}>
        <TableViewport label={`${listLabel} table`} loading={loading}>
          {loading && <p role="status" aria-label="Loading users" className="sr-only">Loading users</p>}
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="sticky top-0 z-20">
              <tr
                className={`border-b text-[11px] font-semibold uppercase tracking-wider ${
                  darkMode
                    ? 'border-zinc-800 bg-[#0d0f12] text-zinc-400'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <th scope="col" className="px-4 py-3">User</th>
                <th scope="col" className="hidden w-28 px-2 py-3 @xl:table-cell">Exam track</th>
                {showPlan && <th scope="col" className="hidden w-25 px-2 py-3 @xl:table-cell">Plan status</th>}
                <th scope="col" title={deleted ? undefined : 'Most recent saved practice attempt or completed mock'}
                  className="hidden w-33 px-2 py-3 @2xl:table-cell">{deleted ? 'Deleted on' : 'Last activity'}</th>
                <th scope="col" className="w-11 @lg:w-28 @3xl:w-36"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody aria-busy={loading} className={`divide-y text-xs ${darkMode ? 'divide-zinc-800' : 'divide-slate-200'}`}>
              {loading ? (
                <TableRowsSkeleton
                  cells={['h-8 w-4/5', 'h-5 w-20 rounded-full', ...(showPlan ? ['h-5 w-16 rounded-full'] : []), 'h-4 w-4/5', 'ml-auto size-5']}
                  count={Math.min(filters.pageSize, items.length || 6)}
                  cellClassName={`h-20 px-3 py-3 nth-2:hidden @xl:nth-2:table-cell ${showPlan ? 'nth-3:hidden @xl:nth-3:table-cell nth-4:hidden @2xl:nth-4:table-cell' : 'nth-3:hidden @2xl:nth-3:table-cell'}`}
                />
              ) : error || !items.length ? (
                <tr>
                  <td colSpan={showPlan ? 5 : 4} className="px-4 py-12 text-center text-slate-500 dark:text-zinc-400 font-medium">
                    {error
                      ? <span role="alert" className="font-semibold text-rose-700 dark:text-rose-300">{error}</span>
                      : `No ${listLabel.toLowerCase()} match your current search or filters.`}
                  </td>
                </tr>
              ) : (
                items.map((account) => {
                  const name = account.name || 'User account';
                  const track = examTrack(account.learning);
                  const activity = deleted ? formatDateTime(account.moderation?.deletedAt)
                    : account.learning ? formatDateTime(account.learning.lastActivityAt) : 'Unavailable';
                  const profileParams = new URLSearchParams(searchParams);
                  profileParams.set('account', String(deleted ? account.id : account.accountNumber || account.id));
                  profileParams.delete('tab');
                  return (
                    <tr
                      key={account.id}
                      className="group relative h-20 transition-colors hover:bg-slate-50 focus-within:bg-slate-50 @md:h-16 dark:hover:bg-zinc-800/50 dark:focus-within:bg-zinc-800/50"
                    >
                      <td className="py-3 pr-2 pl-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar account={account} className="size-9 text-xs" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm leading-5 font-semibold text-slate-900 dark:text-zinc-100">{name}</p>
                            <div className="mt-0.5 flex items-center gap-1.5 text-slate-600 dark:text-zinc-400">
                              <span className="min-w-0 truncate">{account.email}</span>
                              {account.emailVerified && (
                                <CheckCircle2 role="img" aria-label="Verified email" className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              )}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                              <UserRoleBadge role={account.role} isStaff={account.isStaff} />
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400">{formatAccountNumber(account.accountNumber)}</span>
                              <span className="text-[11px] font-medium @xl:hidden">{track}</span>
                              {showPlan && <span className="@xl:hidden"><PlanBadge plan={account.plan} /></span>}
                            </div>
                            <p className="mt-1 text-[11px] tabular-nums text-slate-500 @2xl:hidden dark:text-zinc-400">
                              {deleted ? 'Deleted' : 'Last activity'} · {activity}
                            </p>
                            <ModerationBadges state={account.moderation} />
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-2 py-3 font-medium @xl:table-cell">
                        {track}
                      </td>
                      {showPlan && <td className="hidden px-2 py-3 @xl:table-cell"><PlanBadge plan={account.plan} /></td>}
                      <td className="hidden px-2 py-3 tabular-nums text-slate-600 @2xl:table-cell dark:text-zinc-300">
                        {activity}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center justify-end gap-1">
                          {canManageRoles && !deleted && !account.moderation?.deletedAt && account.role === 'student' && (
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              aria-label={`Manage roles for ${account.email}`}
                              title="Manage roles"
                              className="relative z-10 hidden size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-600 @3xl:grid dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
                              onClick={() => openRoleManager(account)}
                            >
                              <ShieldCheck aria-hidden="true" className="size-4" />
                            </button>
                          )}
                          <Link to={`?${profileParams}`} aria-label={`View user ${name} (${account.email})`}
                            className="inline-flex min-h-8 items-center gap-1 whitespace-nowrap rounded-lg px-1 text-xs font-semibold text-cyan-800 outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-cyan-600 focus-visible:after:ring-inset @lg:px-2 dark:text-cyan-300">
                            <span className="hidden @lg:inline">View user</span>
                            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableViewport>
        <TablePagination
          label={`${listLabel} pages`} itemName="user" data={data} page={currentPage} pageSize={filters.pageSize}
          loading={loading} error={error} onPageChange={requestPage}
          onPageSizeChange={(pageSize) => changeFilters({ pageSize })}
        />
      </div>
      {canManageRoles && roleUser && (
        <UserRolesDialog
          user={roleUser}
          onClose={() => setRoleUser(null)}
          onSaved={() => {
            setRoleNotice(`Dashboard roles updated for ${roleUser.email}.`);
            setRoleUser(null);
            refreshDirectory();
          }}
        />
      )}
    </section>
  );
}
