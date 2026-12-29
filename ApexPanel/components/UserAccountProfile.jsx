import { useEffect, useRef, useState } from 'react';
import { CyanBarsLoader } from '../../PTEDashboard/shared/CyanBarsLoader';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, BookOpen, CreditCard, Headphones, ShieldCheck, UserRound } from 'lucide-react';
import { isPortalRestricted } from '../../backend/shared/accountAccess.js';
import { accountKeyFromNumber, formatAccountNumber } from '../../backend/shared/accountNumber.js';
import { LoadingSkeleton, Shimmer } from '../../frontend/src/components/common/LoadingSkeleton';
import { fetchDirectoryAccount, fetchUserDashboardRoles } from '../services/apexPanelApi';
import { formatDateTime, ModerationBadges, PROVIDER_LABELS, UserAvatar, UserRoleBadge } from './UserIdentity';
import UserModerationPanel from './UserModerationPanel';
import UserRolesDialog from './UserRolesDialog';
import LearningHistoryRestore from './LearningHistoryRestore';
import UserWorkspaceRecords, { useWorkspaceRequest, WorkspaceLoad, WorkspacePlan, workspaceUrl } from './UserWorkspaceRecords';

const tabs = [
  { id: 'overview', label: 'Overview', Icon: UserRound },
  { id: 'learning', label: 'Learning', Icon: BookOpen },
  { id: 'billing', label: 'Billing', Icon: CreditCard },
  { id: 'support', label: 'Support', Icon: Headphones },
  { id: 'access', label: 'Access & History', Icon: ShieldCheck },
];
const card = 'rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]';
const muted = 'text-slate-600 dark:text-zinc-400';
const button = 'inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-cyan-500 dark:border-zinc-700';

function useAccountSection(accountId, section = '') {
  const [request, setRequest] = useState(null);
  const [version, setVersion] = useState(0);
  const validId = Boolean(accountKeyFromNumber(accountId)) || (/^\d+$/.test(accountId) && Number(accountId) > 0 && Number(accountId) <= 0xffffffff);
  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    fetchDirectoryAccount(accountId, controller.signal, section).then(
      (data) => { if (!controller.signal.aborted) setRequest({ data }); },
      (error) => { if (!controller.signal.aborted) setRequest({ error }); },
    );
    return () => controller.abort();
  }, [accountId, section, validId, version]);
  if (!validId) return { error: { message: 'Invalid account number.' } };
  return {
    ...request,
    refresh: () => { setRequest(null); setVersion((value) => value + 1); },
    update: (changes) => setRequest((previous) => previous?.data ? { data: { ...previous.data, ...changes } } : previous),
  };
}

function SectionState({ request, label }) {
  if (request.error) {
    return (
      <div className={`${card} space-y-3 p-5`}>
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{request.error.message || `Could not load ${label.toLowerCase()}.`}</p>
        {request.refresh && <button type="button" onClick={request.refresh} className={`${button} cursor-pointer`}>Try again</button>}
      </div>
    );
  }
  return (
    <LoadingSkeleton label={`Loading ${label.toLowerCase()}`} className={`${card} space-y-3 p-5`}>
      <Shimmer className="h-7 w-44 max-w-full" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Shimmer className="h-16" />
        <Shimmer className="h-16" />
      </div>
    </LoadingSkeleton>
  );
}

function Fields({ fields }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <dt className={`text-xs font-medium ${muted}`}>{label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SummaryLink({ children, to }) {
  return <Link to={to} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-sm font-medium hover:border-theme-primary dark:border-zinc-800">
    <span className="min-w-0">{children}</span><ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-theme-primary dark:text-theme-dark-accent" />
  </Link>;
}

function Overview({ account, searchParams, canSeeBilling, canSeeSupport, canSeeReferrals, canManageRoles }) {
  const { moderation } = account;
  const request = useWorkspaceRequest(account.id, 'workspace');
  const summary = request.data;
  const fields = [
    ['Account number', formatAccountNumber(account.accountNumber) || '—'],
    ['Email address', account.email],
    ['Phone', account.phone ? `${account.phoneCode} ${account.phone}` : 'No phone saved'],
    ['Email verification', account.emailVerified ? 'Verified' : 'Unverified'],
    ['Sign-in method', PROVIDER_LABELS.get(account.authProvider) ?? 'Unknown'],
    ['Last sign-in', formatDateTime(account.lastLoginAt)],
    ['Joined', formatDateTime(account.createdAt)],
  ];
  if (moderation) fields.push(['Account status', moderation.deletedAt ? 'Deleted' : moderation.flaggedAt ? 'Flagged' : 'Current']);
  return (
    <div className="space-y-4">
      {!summary ? <WorkspaceLoad request={request} title="account summary" /> : (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            {summary.tracks.map(({ track, attempts, mocks, completed, inProgress, seconds, lastActivity }) => (
              <section key={track} className={`${card} space-y-3 p-4 sm:p-5`}>
                <h2 className="flex items-center gap-2 text-base font-bold"><BookOpen aria-hidden="true" className="size-4 text-theme-primary dark:text-theme-dark-accent" />
                  {track === 'core' ? 'PTE Core' : 'PTE Academic'}
                </h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  <SummaryLink to={workspaceUrl(searchParams, 'learning', 'practice', { track })}>
                    <strong className="block text-xl tabular-nums">{attempts?.toLocaleString() ?? 'Unavailable'}</strong>
                    <span className={`text-xs ${muted}`}>Saved practice attempts</span>
                  </SummaryLink>
                  <SummaryLink to={workspaceUrl(searchParams, 'learning', 'mocks', { track })}>
                    <strong className="block text-xl tabular-nums">{mocks?.toLocaleString() ?? 'Unavailable'}</strong>
                    <span className={`text-xs ${muted}`}>{mocks == null ? 'Mock sessions' : `${completed} completed · ${inProgress} in progress`}</span>
                  </SummaryLink>
                </div>
                <p className={`text-xs ${muted}`}>
                  {seconds != null && `${Math.floor(seconds / 60).toLocaleString()} min saved practice · `}Last saved attempt {formatDateTime(lastActivity)}
                </p>
              </section>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {canSeeBilling && <section className={`${card} space-y-3 p-4 sm:p-5`}>
              <h2 className="text-base font-bold">Subscription access</h2>
              <WorkspacePlan plan={summary.plan} />
              <SummaryLink to={workspaceUrl(searchParams, 'billing', 'payments')}>Open billing history</SummaryLink>
            </section>}
            {(canSeeSupport || canSeeReferrals) && <section className={`${card} space-y-3 p-4 sm:p-5`}>
              <h2 className="text-base font-bold">{canSeeSupport && canSeeReferrals ? 'Support and referrals' : canSeeSupport ? 'Support' : 'Referrals'}</h2>
              {canSeeSupport && <SummaryLink to={workspaceUrl(searchParams, 'support', 'tickets')}>
                {summary.openTickets == null ? 'Open ticket count unavailable' : `${summary.openTickets} unresolved tickets`}
              </SummaryLink>}
              {canSeeReferrals && <SummaryLink to={`?view=referrals&referralAccount=${account.accountNumber || account.id}`}>Open referral details</SummaryLink>}
            </section>}
          </div>
          {summary.profile && <section className={`${card} space-y-3 p-4 sm:p-5`}>
            <h2 className="text-base font-bold">Exam preferences</h2>
            <Fields fields={[
              ['Selected exam', summary.profile.track === 'core' ? 'PTE Core' : 'PTE Academic'],
              ['Target score', summary.profile.targetScore || 'Unset'],
              ['Exam date', summary.profile.examDate ? formatDateTime(summary.profile.examDate) : 'Unset'],
              ['Preferred language', summary.profile.language || 'Unset'],
            ]} />
          </section>}
          {summary.unavailable.length > 0 && <p role="status" className="text-xs text-amber-700 dark:text-amber-300">
            Temporarily unavailable · {summary.unavailable.join(', ')}
          </p>}
        </>
      )}
      <section aria-labelledby="user-overview-heading" className={`${card} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="user-overview-heading" className="text-base font-bold">Account details</h2>
          {canManageRoles && <Link className={button} to={workspaceUrl(searchParams, 'access')}>Open Access &amp; History</Link>}
        </div>
        <Fields fields={fields} />
      </section>
    </div>
  );
}

function BillingSummary({ account }) {
  const request = useWorkspaceRequest(account.id, 'workspace/subscription-access');
  return request.data ? <section className={`${card} space-y-3 p-4 sm:p-5`}>
    <h2 className="text-base font-bold">Subscription access</h2>
    <WorkspacePlan plan={request.data} />
  </section> : <WorkspaceLoad request={request} title="subscription access" />;
}

function Access({ account, onUpdated, onRolesSaved }) {
  const [editingRoles, setEditingRoles] = useState(false);
  const [notice, setNotice] = useState('');
  const [assigned, setAssigned] = useState(null);
  const [roleRevision, setRoleRevision] = useState(0);
  const archived = Boolean(account.moderation?.deletedAt);
  const eligible = !archived && account.role !== 'superadmin';
  useEffect(() => {
    if (!eligible) return;
    const controller = new AbortController();
    fetchUserDashboardRoles(account.id, controller.signal).then((roles) => {
      if (!controller.signal.aborted) setAssigned(roles.filter(({ assigned }) => assigned));
    }, () => { if (!controller.signal.aborted) setAssigned(false); });
    return () => controller.abort();
  }, [account.id, eligible, roleRevision]);

  if (account.role === 'superadmin') return <div className={`${card} p-5 text-sm`}>This ApexPanel administrator account is protected.</div>;

  const accessLabel = (portal) => {
    if (archived) return 'Blocked while deleted';
    return isPortalRestricted(account.moderation, portal) ? 'Restricted' : 'Allowed';
  };
  return (
    <div className={card}>
      <div className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Portal access and dashboard roles</h2>
          {!archived && <button type="button" aria-haspopup="dialog" className={`${button} cursor-pointer`} onClick={() => setEditingRoles(true)}>Manage roles</button>}
        </div>
        <Fields fields={[
          ['Student Portal', accessLabel('student')],
          ['ApexPanel', archived || account.isStaff ? accessLabel('dashboard') : 'No dashboard role'],
        ]} />
        {eligible && <div className="space-y-2">
          <h3 className="text-sm font-bold">Assigned roles</h3>
          {assigned === null ? <CyanBarsLoader compact label="Loading assigned roles" />
            : assigned === false ? <p className={`text-sm ${muted}`}>Role assignments unavailable.</p>
            : assigned.length ? <ul className="flex flex-wrap gap-2">{assigned.map(({ id, name }) => (
              <li key={id} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold dark:bg-zinc-800">{name}</li>
            ))}</ul> : <p className={`text-sm ${muted}`}>No dashboard roles assigned.</p>}
        </div>}
        {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      </div>
      <UserModerationPanel account={account} onUpdated={onUpdated} />
      {editingRoles && <UserRolesDialog user={account} onClose={() => setEditingRoles(false)} onSaved={(assignment) => {
        setEditingRoles(false);
        setNotice('Dashboard roles updated.');
        setRoleRevision((version) => version + 1);
        onRolesSaved(assignment);
      }} />}
    </div>
  );
}

export default function UserAccountProfile({ accountId, searchParams, canSeeBilling, canSeeLearningContent, canReviewMocks, canSeeSupport, canSeeReferrals, canManageRoles, canRecoverLearning, onDirectoryChanged }) {
  const request = useAccountSection(accountId);
  const account = request.data;
  const headingRef = useRef(null);
  const availableTabs = tabs.filter(({ id }) => (id !== 'billing' || canSeeBilling) && (id !== 'access' || canManageRoles) && (id !== 'support' || canSeeSupport));
  const [learningRevision, setLearningRevision] = useState(0);
  const [, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') || 'overview';
  const currentTab = availableTabs.some(({ id }) => id === requestedTab) ? requestedTab : 'overview';
  const viewingRecovery = currentTab === 'learning' && canRecoverLearning && searchParams.get('recovery') === '1';
  const listParams = new URLSearchParams(workspaceUrl(searchParams));
  listParams.delete('account');
  listParams.delete('tab');

  function setViewingRecovery(value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('recovery', '1');
    else next.delete('recovery');
    next.delete('record');
    next.delete('recordPage');
    setSearchParams(next);
  }

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: 'nearest' });
  }, [accountId]);

  return (
    <section aria-labelledby="user-account-heading" className="space-y-4">
      <Link className={button} to={`?${listParams}`}>
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to Users
      </Link>
      <div className={card}>
        <div className="flex min-w-0 items-start gap-3 p-4 sm:items-center sm:gap-4 sm:p-6">
          {account && <UserAvatar account={account} className="size-12 text-lg sm:size-16 sm:text-xl" />}
          <div className="min-w-0">
            <h1 id="user-account-heading" ref={headingRef} tabIndex={-1} className="break-words text-xl font-black outline-none sm:text-2xl">
              {account?.name || 'User account'}
            </h1>
            {account && <>
              <p className={`mt-1 break-all text-sm ${muted}`}>{account.email}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <UserRoleBadge role={account.role} isStaff={account.isStaff} />
                {account.accountNumber && <span className={`text-xs font-semibold tabular-nums ${muted}`}>Account {formatAccountNumber(account.accountNumber)}</span>}
                <ModerationBadges state={account.moderation} />
              </div>
            </>}
          </div>
        </div>
        {account && <nav aria-label="User account sections" className="flex flex-wrap gap-1 border-t border-slate-100 px-2 py-2 sm:px-4 dark:border-zinc-800">
          {availableTabs.map(({ id, label, Icon }) => {
            const next = workspaceUrl(searchParams, id);
            return (
              <Link key={id} to={next} aria-current={id === currentTab ? 'page' : undefined}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-slate-100 aria-[current=page]:bg-cyan-500/10 aria-[current=page]:text-cyan-800 sm:px-3 sm:text-sm dark:hover:bg-zinc-800 dark:aria-[current=page]:text-cyan-300">
                <Icon aria-hidden="true" className="size-4" /> {label}
              </Link>
            );
          })}
        </nav>}
      </div>
      {!account ? <SectionState request={request} label="user account" /> : (
        <>
          {currentTab === 'overview' && <Overview account={account} searchParams={searchParams}
            canSeeBilling={canSeeBilling} canSeeSupport={canSeeSupport} canSeeReferrals={canSeeReferrals} canManageRoles={canManageRoles} />}
          {currentTab === 'billing' && <BillingSummary account={account} />}
          {currentTab === 'access' && <Access account={account}
            onUpdated={(moderation) => { request.update({ moderation }); onDirectoryChanged(); }}
            onRolesSaved={(assignment) => {
              if (typeof assignment?.isStaff === 'boolean') request.update({ isStaff: assignment.isStaff });
              else request.refresh();
              onDirectoryChanged();
            }} />}
          {currentTab === 'learning' && canRecoverLearning && <LearningHistoryRestore key={account.id} userId={account.id}
            viewingRecovery={viewingRecovery} onViewRecovery={setViewingRecovery}
            onRestored={() => { setViewingRecovery(false); setLearningRevision(value => value + 1); }} />}
          {currentTab !== 'overview' && <UserWorkspaceRecords key={`${currentTab}:${learningRevision}:${viewingRecovery}`} account={account} tab={currentTab}
            canSeeLearningContent={canSeeLearningContent} canReviewMocks={canReviewMocks} recovery={viewingRecovery} />}
        </>
      )}
    </section>
  );
}
