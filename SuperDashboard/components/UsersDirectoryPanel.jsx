import { Fragment, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { fetchAdminUsers } from '../services/superAdminApi';
import { ChartSkeleton, LoadingNumber, LoadingSkeleton, Shimmer, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import UserRolesDialog from './UserRolesDialog';

const UserActivityChart = lazy(() => import('../plugins/chart-js/UserActivityChart'));
const DIRECTORY_VIEW_STATE = 'ninetypteUsersDirectory';
const USER_ROW_PLACEHOLDERS = ['h-7 w-4/5', 'h-4 w-4/5', 'h-4 w-3/4', 'h-5 w-4/5 rounded-full', 'h-5 w-3/4 rounded-full', 'h-4 w-3/4', 'h-4 w-2/3'];

const DEFAULT_FILTERS = {
  search: '',
  activity: 'logged_in',
  role: 'all',
  provider: 'all',
  sort: 'recent_login',
  pageSize: 10,
};

const PROVIDER_LABELS = new Map([
  ['local', { label: 'Email', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' }],
  ['google', { label: 'Google', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' }],
  ['both', { label: 'Email + Google', badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-400' }],
]);

function formatDateTime(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Never';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(name = '', email = '') {
  const clean = String(name || '').trim();
  if (clean) {
    const parts = clean.split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() || '').join('') || 'U';
  }
  return String(email || 'U')[0]?.toUpperCase() || 'U';
}

function UserActivitySkeleton({ cardClass }) {
  return (
    <LoadingSkeleton label="Loading user activity" className={`${cardClass} space-y-3 p-4 shadow-xs sm:p-5`}>
      <div className="space-y-1">
        <Shimmer className="h-6 w-28" />
        <Shimmer className="h-4 w-3/4 max-w-lg" />
      </div>
      <ChartSkeleton className="h-48 sm:h-56" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <Shimmer key={index} className="h-12" />)}
      </div>
    </LoadingSkeleton>
  );
}

/**
 * Super Admin logged-in & registered users table with search, role/provider/activity filters, sorting, and pagination.
 */
export default function UsersDirectoryPanel({ darkMode, canManageRoles }) {
  const { key } = useLocation();
  const [filters, setFilters] = useState(() => ({ ...DEFAULT_FILTERS, ...window.history.state?.[DIRECTORY_VIEW_STATE]?.filters }));
  const [pageNumber, setPageNumber] = useState(() => window.history.state?.[DIRECTORY_VIEW_STATE]?.pageNumber || 1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [roleUser, setRoleUser] = useState(null);
  const [roleNotice, setRoleNotice] = useState('');
  const requestRef = useRef(null);

  useLayoutEffect(() => {
    try {
      window.history.replaceState({ ...window.history.state, [DIRECTORY_VIEW_STATE]: { filters, pageNumber } }, '');
    } catch {
      // The directory can still be used when history state cannot be saved.
    }
  }, [filters, key, pageNumber]);

  useEffect(() => {
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = setTimeout(() => {
      fetchAdminUsers({
        ...filters,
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
  }, [filters, pageNumber, refreshVersion]);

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
    if (activity !== filters.activity) changeFilters({ activity });
  }, [changeFilters, filters.activity]);

  const clearFilters = () => {
    changeFilters({
      ...DEFAULT_FILTERS,
      pageSize: filters.pageSize,
    });
  };

  const currentPage = data?.page || pageNumber;
  const totalPages = data?.totalPages || currentPage;
  const items = data?.items || [];
  const initialLoading = loading && !data;
  const total = data?.total || 0;
  const summary = data?.summary || {};
  const firstRow = total ? (currentPage - 1) * (data?.pageSize || filters.pageSize) + 1 : 0;
  const pageLinks = [
    ...new Set([
      1,
      Math.max(1, currentPage - 1),
      currentPage,
      Math.min(totalPages, currentPage + 1),
      totalPages,
    ]),
  ];
  const hasActiveFilters = Boolean(
    filters.search ||
      filters.activity !== DEFAULT_FILTERS.activity ||
      filters.role !== 'all' ||
      filters.provider !== 'all' ||
      filters.sort !== DEFAULT_FILTERS.sort
  );
  const canChangePage = Boolean(data && !loading && !error);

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
          <h1
            id="users-directory-heading"
            className={`mt-1 text-2xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}
          >
            Users
          </h1>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Track every signed-in student and admin account with live search, filters, sorting, and pagination.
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

      {/* Live Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Accounts', value: summary.totalUsers, Icon: Users, accent: 'text-cyan-500 bg-cyan-500/10' },
          { label: 'Logged-In Users', value: summary.loggedInUsers, Icon: UserCheck, accent: 'text-emerald-500 bg-emerald-500/10' },
          { label: 'Active Last 24h', value: summary.activeLast24h, Icon: Clock, accent: 'text-amber-500 bg-amber-500/10' },
          { label: 'Students', value: summary.students, Icon: ShieldCheck, accent: 'text-violet-500 bg-violet-500/10' },
        ].map(({ label, value, Icon, accent }) => (
          <div key={label} className={`${cardClass} p-4 flex items-center justify-between gap-3 shadow-xs`}>
            <div>
              <p className={`text-[11px] font-bold uppercase tracking-wide ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                {label}
              </p>
              <p className={`mt-1 min-h-8 text-2xl font-black tabular-nums ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                <LoadingNumber loading={initialLoading} value={value?.toLocaleString()} className="w-[4ch]" />
              </p>
            </div>
            <span className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>
              <Icon className="size-5" />
            </span>
          </div>
        ))}
      </div>

      {initialLoading ? <UserActivitySkeleton cardClass={cardClass} /> : data?.summary && (
        <Suspense fallback={<UserActivitySkeleton cardClass={cardClass} />}>
          <UserActivityChart
            darkMode={darkMode}
            summary={data.summary}
            activity={filters.activity}
            onSelectActivity={selectActivity}
            stale={Boolean(error)}
          />
        </Suspense>
      )}

      {/* Search & Filters */}
      <div className={`${cardClass} p-4 space-y-3 shadow-xs`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="relative block min-w-[220px] flex-1">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search users by name, email, or phone"
              placeholder="Search by name, email, or phone..."
              value={filters.search}
              maxLength={120}
              onChange={(event) => changeFilters({ search: event.target.value })}
              className={`${controlClass} w-full pl-9`}
            />
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                darkMode
                  ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            aria-label="Filter by login activity"
            value={filters.activity}
            onChange={(event) => selectActivity(event.target.value)}
            className={controlClass}
          >
            <option value="logged_in">Logged-In Users</option>
            <option value="24h">Active Last 24 Hours</option>
            <option value="7d">Active Last 7 Days</option>
            <option value="30d">Active Last 30 Days</option>
            <option value="all">All Accounts</option>
          </select>

          <select
            aria-label="Filter by role"
            value={filters.role}
            onChange={(event) => changeFilters({ role: event.target.value })}
            className={controlClass}
          >
            <option value="all">All Roles</option>
            <option value="student">Students</option>
            <option value="superadmin">Super Admin</option>
          </select>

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
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-500">
          {error}
        </div>
      )}

      {/* Users Table */}
      {roleNotice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{roleNotice}</p>}
      <div className={`${cardClass} overflow-hidden shadow-xs`}>
        <div className="overflow-x-auto">
          {loading && <p role="status" aria-label="Loading users" className="sr-only">Loading users</p>}
          <table aria-busy={loading} className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr
                className={`border-b text-[11px] font-extrabold uppercase tracking-wider ${
                  darkMode
                    ? 'border-zinc-800 bg-[#0d0f12] text-zinc-400'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Auth Method</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Last Login</th>
                <th className="px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody className={`divide-y text-xs ${darkMode ? 'divide-zinc-800' : 'divide-slate-200'}`}>
              {loading ? (
                <TableRowsSkeleton
                  cells={USER_ROW_PLACEHOLDERS}
                  count={Math.min(filters.pageSize, items.length || 10)}
                  cellClassName="h-14 px-4 py-3"
                />
              ) : !items.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500 dark:text-zinc-400 font-medium">
                    No users match your current search or filter criteria.
                  </td>
                </tr>
              ) : (
                items.map((account) => {
                  const providerMeta = PROVIDER_LABELS.get(account.authProvider) || PROVIDER_LABELS.get('local');
                  const fullPhone = account.phone ? `${account.phoneCode || ''} ${account.phone}`.trim() : '—';
                  return (
                    <tr
                      key={account.id}
                      className={`transition ${
                        darkMode ? 'hover:bg-zinc-800/40' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {account.avatarUrl ? (
                            <img
                              src={account.avatarUrl}
                              alt=""
                              className="size-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-zinc-700"
                            />
                          ) : (
                            <span className="size-8 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold text-xs flex items-center justify-center shrink-0">
                              {getInitials(account.name, account.email)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className={`font-bold truncate max-w-[180px] ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                              {account.name || 'Student'}
                            </p>
                            <p className={`text-[10px] font-mono ${darkMode ? 'text-zinc-500' : 'text-slate-400'}`}>
                              ID #{account.id}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5 min-w-0">
                          <span className={`truncate max-w-[220px] ${darkMode ? 'text-zinc-200' : 'text-slate-700'}`}>
                            {account.email}
                          </span>
                          {account.emailVerified && (
                            <CheckCircle2
                              aria-label="Verified email"
                              title="Verified email"
                              className="size-3.5 shrink-0 text-emerald-500"
                            />
                          )}
                        </div>
                      </td>

                      <td className={`px-4 py-3 tabular-nums whitespace-nowrap ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>
                        {fullPhone}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${providerMeta.badge}`}>
                          {providerMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                              account.role === 'superadmin'
                                ? 'bg-slate-900 text-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-300'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {account.role === 'superadmin' ? 'Super Admin' : 'Student'}
                          </span>
                          {canManageRoles && account.role === 'student' && (
                            <button
                              type="button"
                              aria-label={`Manage roles for ${account.email}`}
                              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 text-xs font-semibold text-cyan-800 hover:border-cyan-400 hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 dark:border-cyan-800 dark:bg-cyan-950 dark:text-cyan-200 dark:hover:border-cyan-600 dark:hover:bg-cyan-900"
                              onClick={() => { setRoleNotice(''); setRoleUser(account); }}
                            >
                              <ShieldCheck aria-hidden="true" className="size-3.5" /> Manage roles
                            </button>
                          )}
                        </div>
                      </td>

                      <td className={`px-4 py-3 tabular-nums whitespace-nowrap ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>
                        {formatDateTime(account.lastLoginAt)}
                      </td>

                      <td className={`px-4 py-3 tabular-nums whitespace-nowrap ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                        {formatDateTime(account.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <nav
          aria-label="Users pages"
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t px-4 py-3 text-xs ${
            darkMode ? 'border-zinc-800' : 'border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-medium">
              Rows per page
              <select
                value={filters.pageSize}
                onChange={(event) => changeFilters({ pageSize: Number(event.target.value) })}
                className={controlClass}
              >
                {[10, 20, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <p role="status" className="inline-flex items-center gap-1.5 tabular-nums text-slate-500 dark:text-zinc-400">
              <span>
                {loading
                  ? <>Showing <LoadingNumber loading className="w-[9ch]" /> users</>
                  : error
                    ? 'Results unavailable'
                    : total
                      ? `${firstRow}–${firstRow + items.length - 1} of ${total} users`
                      : '0 users'}
              </span>
            </p>
          </div>

          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={!canChangePage || currentPage <= 1}
              onClick={() => requestPage(currentPage - 1)}
              className={`${controlClass} cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <ChevronLeft className="size-4" />
            </button>
            {pageLinks.map((num, idx) => (
              <Fragment key={num}>
                {num - pageLinks[idx - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
                <button
                  type="button"
                  aria-label={`Page ${num}`}
                  aria-current={num === currentPage ? 'page' : undefined}
                  disabled={!canChangePage}
                  onClick={() => {
                    if (num !== currentPage) requestPage(num);
                  }}
                  className={`min-w-8 rounded-xl border px-2.5 py-1.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed ${
                    num === currentPage
                      ? 'border-cyan-500 bg-cyan-500 text-white'
                      : darkMode
                        ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {num}
                </button>
              </Fragment>
            ))}
            <button
              type="button"
              aria-label="Next page"
              disabled={!canChangePage || currentPage >= totalPages}
              onClick={() => requestPage(currentPage + 1)}
              className={`${controlClass} cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </nav>
      </div>
      {canManageRoles && roleUser && (
        <UserRolesDialog
          user={roleUser}
          onClose={() => setRoleUser(null)}
          onSaved={() => {
            setRoleNotice(`Dashboard roles updated for ${roleUser.email}.`);
            setRoleUser(null);
          }}
        />
      )}
    </section>
  );
}
