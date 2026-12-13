import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { fetchAdminUsers } from '../services/superAdminApi';
import { isPortalRestricted } from '../../backend/shared/accountAccess.js';
import { ChartSkeleton, LoadingSkeleton, Shimmer, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { TablePagination, TableViewport } from './PaginatedTable';
import UserRolesDialog from './UserRolesDialog';
import UserModerationPanel from './UserModerationPanel';

const UserActivityChart = lazy(() => import('../plugins/chart-js/UserActivityChart'));
const DIRECTORY_VIEW_STATE = 'ninetypteUsersDirectory';
const USER_ROW_PLACEHOLDERS = ['h-8 w-4/5', 'h-5 w-20 rounded-full', 'h-4 w-4/5', 'h-4 w-4/5', 'ml-auto size-5'];

const DEFAULT_FILTERS = {
  search: '',
  activity: 'logged_in',
  role: 'all',
  provider: 'all',
  sort: 'recent_login',
  pageSize: 10,
  scope: 'active',
  status: 'all',
};

const ACCOUNT_LISTS = [
  ['active', 'Current users'],
  ['flagged', 'Flagged users'],
  ['deleted', 'Deleted users'],
];

const PROVIDER_LABELS = new Map([
  ['local', 'Email'],
  ['google', 'Google'],
  ['both', 'Email + Google'],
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

function UserAvatar({ account, className }) {
  return account.avatarUrl ? (
    <img src={account.avatarUrl} alt="" className={`${className} shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-zinc-700`} />
  ) : (
    <span aria-hidden="true" className={`${className} grid shrink-0 place-items-center rounded-full bg-cyan-500/15 font-bold text-cyan-700 dark:text-cyan-300`}>
      {getInitials(account.name, account.email)}
    </span>
  );
}

function UserRoleBadge({ role, isStaff }) {
  const isAdmin = role === 'superadmin';
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
      isAdmin
        ? 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200'
        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    }`}>
      {isAdmin && <ShieldCheck aria-hidden="true" className="size-3" />}
      {isAdmin ? 'Super Admin' : isStaff ? 'Staff' : 'Student'}
    </span>
  );
}

function ModerationBadges({ state }) {
  if (!state) return null;
  const restricted = isPortalRestricted(state, 'student') || isPortalRestricted(state, 'dashboard');
  if (!state.deletedAt && !state.flaggedAt && !restricted) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold">
      {state.deletedAt ? <span className="text-rose-700 dark:text-rose-300">Deleted</span> : (
        <>
          {state.flaggedAt && <span className="text-amber-700 dark:text-amber-300">Flagged</span>}
          {restricted && <span className="text-rose-700 dark:text-rose-300">Restricted</span>}
        </>
      )}
    </div>
  );
}

function UserDetailsDialog({ account, onClose, onManageRoles, onModerationUpdated, notice }) {
  const dialogRef = useRef(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function closeDialog() {
    dialogRef.current.close();
    onClose();
  }

  const details = [
    { label: 'Phone', value: account.phone ? `${account.phoneCode || ''} ${account.phone}`.trim() : 'Not provided' },
    { label: 'Sign-in method', value: PROVIDER_LABELS.get(account.authProvider) || PROVIDER_LABELS.get('local') },
    { label: 'Last login', value: formatDateTime(account.lastLoginAt) },
    { label: 'Joined', value: formatDateTime(account.createdAt) },
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        closeDialog();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDialog();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col">
        <header className="shrink-0 border-b border-slate-200 bg-slate-50 p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-start gap-3 sm:gap-4">
            <UserAvatar account={account} className="size-12 text-base sm:size-14" />
            <div className="min-w-0 flex-1 self-center">
              <h2 id={headingId} className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">{account.name || 'Student'}</h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-xs text-slate-500 dark:text-zinc-400">User #{account.id}</span>
                <UserRoleBadge role={account.role} isStaff={account.isStaff} />
              </div>
              <ModerationBadges state={account.moderation} />
            </div>
            <button type="button" onClick={closeDialog} aria-label="Close user details" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-400 dark:hover:bg-zinc-800">
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          {onManageRoles && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" aria-haspopup="dialog" onClick={onManageRoles} className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg bg-cyan-700 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600">
                <ShieldCheck aria-hidden="true" className="size-4" />
                Manage roles
              </button>
              {notice && <p role="status" className="min-w-0 text-xs text-emerald-700 [overflow-wrap:anywhere] dark:text-emerald-300">{notice}</p>}
            </div>
          )}
        </header>

        <div className="min-h-0 overflow-y-auto overscroll-contain">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-4 text-sm sm:p-6">
            <div className="col-span-2 min-w-0 rounded-xl border border-slate-200 px-3.5 py-3 dark:border-zinc-700">
              <dt className="text-xs font-medium text-slate-500 dark:text-zinc-400">Email address</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{account.email}</span>
                <span className={`inline-flex items-center gap-1 text-xs font-medium ${account.emailVerified ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-600 dark:text-zinc-400'}`}>
                  {account.emailVerified && <CheckCircle2 aria-hidden="true" className="size-3.5" />}
                  {account.emailVerified ? 'Verified' : 'Unverified'}
                </span>
              </dd>
            </div>
            {details.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs font-medium text-slate-500 dark:text-zinc-400">{label}</dt>
                <dd className="mt-1 font-medium tabular-nums [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>

          {onModerationUpdated && <UserModerationPanel account={account} onUpdated={onModerationUpdated} />}
        </div>
      </div>
    </dialog>
  );
}

function UserActivitySkeleton({ cardClass }) {
  return (
    <LoadingSkeleton label="Loading user activity" className={`${cardClass} space-y-3 p-4 shadow-xs sm:p-5 [&_.loading-shimmer]:[animation:none]`}>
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
  const [selectedUser, setSelectedUser] = useState(null);
  const [roleUser, setRoleUser] = useState(null);
  const [roleNotice, setRoleNotice] = useState('');
  const requestRef = useRef(null);
  const refreshButtonRef = useRef(null);
  const scope = canManageRoles ? filters.scope : 'active';
  const deleted = scope === 'deleted';
  const flagged = scope === 'flagged';
  const currentList = !deleted && !flagged;
  const listLabel = deleted ? 'Deleted users' : flagged ? 'Flagged users' : 'Users';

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
        scope: deleted ? 'deleted' : 'active',
        activity: flagged ? 'all' : filters.activity,
        status: flagged ? 'flagged' : filters.status,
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
  }, [deleted, filters, flagged, pageNumber, refreshVersion]);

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
      (currentList && filters.status !== 'all') ||
      filters.sort !== DEFAULT_FILTERS.sort
  );

  function openRoleManager(account) {
    setRoleNotice('');
    setRoleUser(account);
  }

  function applyModeration(userId, moderation) {
    setSelectedUser((account) => account?.id === userId ? { ...account, moderation } : account);
    setData((previous) => previous && ({
      ...previous,
      items: previous.items.map((account) => account.id === userId ? { ...account, moderation } : account),
    }));
    setRefreshVersion((version) => version + 1);
  }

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
          ref={refreshButtonRef}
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
                {value?.toLocaleString() ?? '—'}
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
        {canManageRoles && (
          <div role="group" aria-label="Account lists" className="flex flex-wrap gap-2">
            {ACCOUNT_LISTS.map(([list, label]) => (
              <button
                key={list} type="button" aria-pressed={list === scope}
                onClick={() => { if (list !== scope) changeFilters({ scope: list, status: 'all' }); }}
                className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold aria-pressed:border-cyan-500 aria-pressed:bg-cyan-500/10 aria-pressed:text-cyan-800 dark:border-zinc-700 dark:aria-pressed:text-cyan-300"
              >{label}</button>
            ))}
          </div>
        )}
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

        <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${!currentList ? 'lg:grid-cols-3' : canManageRoles ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
          {currentList && <select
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
          </select>}

          <select
            aria-label="Filter by role"
            value={filters.role}
            onChange={(event) => changeFilters({ role: event.target.value })}
            className={controlClass}
          >
            <option value="all">All Roles</option>
            <option value="student">Students</option>
            <option value="staff">Dashboard Staff</option>
            <option value="superadmin">Super Admin</option>
          </select>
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
      </div>

      {/* Users Table */}
      {roleNotice && !selectedUser && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{roleNotice}</p>}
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
                <th scope="col" className="hidden w-28 px-3 py-3 @md:table-cell">Role</th>
                <th scope="col" className="hidden w-40 px-3 py-3 @xl:table-cell">{deleted ? 'Deleted on' : 'Last login'}</th>
                <th scope="col" className="hidden w-40 px-3 py-3 @3xl:table-cell">Joined</th>
                <th scope="col" className="w-11 @md:w-20"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody aria-busy={loading} className={`divide-y text-xs ${darkMode ? 'divide-zinc-800' : 'divide-slate-200'}`}>
              {loading ? (
                <TableRowsSkeleton
                  cells={USER_ROW_PLACEHOLDERS}
                  count={Math.min(filters.pageSize, items.length || 6)}
                  cellClassName="h-20 px-4 py-3 nth-2:hidden nth-3:hidden nth-4:hidden @md:h-16 @md:nth-2:table-cell @xl:nth-3:table-cell @3xl:nth-4:table-cell"
                />
              ) : error || !items.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500 dark:text-zinc-400 font-medium">
                    {error
                      ? <span role="alert" className="font-semibold text-rose-700 dark:text-rose-300">{error}</span>
                      : `No ${listLabel.toLowerCase()} match your current search or filters.`}
                  </td>
                </tr>
              ) : (
                items.map((account) => {
                  const name = account.name || 'Student';
                  return (
                    <tr
                      key={account.id}
                      className="group relative h-20 transition-colors hover:bg-slate-50 focus-within:bg-slate-50 @md:h-16 dark:hover:bg-zinc-800/50 dark:focus-within:bg-zinc-800/50"
                    >
                      <td className="py-3 pr-2 pl-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar account={account} className="size-9 text-xs" />
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              aria-label={`View details for ${name} (${account.email})`}
                              className="block max-w-full cursor-pointer truncate rounded text-left text-sm leading-5 font-semibold text-slate-900 outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-cyan-600 focus-visible:after:ring-inset dark:text-zinc-100 dark:focus-visible:after:ring-cyan-400"
                              onClick={() => {
                                setRoleNotice('');
                                setSelectedUser(account);
                              }}
                            >
                              {name}
                            </button>
                            <div className="mt-0.5 flex items-center gap-1.5 text-slate-600 dark:text-zinc-400">
                              <span className="min-w-0 truncate">{account.email}</span>
                              {account.emailVerified && (
                                <CheckCircle2 role="img" aria-label="Verified email" className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              )}
                            </div>
                            <div className="mt-1.5 @md:hidden"><UserRoleBadge role={account.role} isStaff={account.isStaff} /></div>
                            <ModerationBadges state={account.moderation} />
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-3 py-3 @md:table-cell">
                        <UserRoleBadge role={account.role} isStaff={account.isStaff} />
                      </td>
                      <td className="hidden px-3 py-3 tabular-nums text-slate-600 @xl:table-cell dark:text-zinc-300">
                        {formatDateTime(deleted ? account.moderation?.deletedAt : account.lastLoginAt)}
                      </td>
                      <td className="hidden px-3 py-3 tabular-nums text-slate-500 @3xl:table-cell dark:text-zinc-400">
                        {formatDateTime(account.createdAt)}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center justify-end gap-1">
                          {canManageRoles && !deleted && !account.moderation?.deletedAt && account.role === 'student' && (
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              aria-label={`Manage roles for ${account.email}`}
                              title="Manage roles"
                              className="relative z-10 hidden size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-600 @md:grid dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
                              onClick={() => openRoleManager(account)}
                            >
                              <ShieldCheck aria-hidden="true" className="size-4" />
                            </button>
                          )}
                          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400 group-hover:text-cyan-700 group-focus-within:text-cyan-700 dark:text-zinc-500 dark:group-hover:text-cyan-300 dark:group-focus-within:text-cyan-300" />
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
      {selectedUser && (
        <UserDetailsDialog
          account={selectedUser}
          notice={roleNotice}
          onClose={() => {
            if (document.activeElement === document.body) refreshButtonRef.current?.focus({ preventScroll: true });
            setSelectedUser(null);
          }}
          onManageRoles={canManageRoles && selectedUser.role === 'student' && !selectedUser.moderation?.deletedAt ? () => openRoleManager(selectedUser) : undefined}
          onModerationUpdated={canManageRoles && selectedUser.moderation && selectedUser.role === 'student' ? (state) => applyModeration(selectedUser.id, state) : undefined}
        />
      )}
      {canManageRoles && roleUser && (
        <UserRolesDialog
          user={roleUser}
          onClose={() => setRoleUser(null)}
          onSaved={() => {
            setRoleNotice(`Dashboard roles updated for ${roleUser.email}.`);
            setRoleUser(null);
            setRefreshVersion((version) => version + 1);
          }}
        />
      )}
    </section>
  );
}
