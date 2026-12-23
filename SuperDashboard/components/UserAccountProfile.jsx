import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, CreditCard, ShieldCheck, UserRound } from 'lucide-react';
import { isPortalRestricted } from '../../backend/shared/accountAccess.js';
import { LoadingSkeleton, Shimmer } from '../../frontend/src/components/common/LoadingSkeleton';
import { fetchDirectoryAccount } from '../services/superAdminApi';
import { formatDateTime, ModerationBadges, PlanBadge, PROVIDER_LABELS, UserAvatar, UserRoleBadge } from './UserIdentity';
import UserModerationPanel from './UserModerationPanel';
import UserRolesDialog from './UserRolesDialog';

const tabs = [
  { id: 'overview', label: 'Overview', Icon: UserRound },
  { id: 'learning', label: 'Learning', Icon: BookOpen },
  { id: 'billing', label: 'Billing', Icon: CreditCard },
  { id: 'access', label: 'Access & History', Icon: ShieldCheck },
];
const card = 'rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]';
const muted = 'text-slate-600 dark:text-zinc-400';
const button = 'inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-cyan-500 dark:border-zinc-700';
const divider = 'divide-y divide-slate-100 dark:divide-zinc-800';

function useAccountSection(accountId, section = '') {
  const [request, setRequest] = useState(null);
  const [version, setVersion] = useState(0);
  const validId = /^\d+$/.test(accountId) && Number(accountId) > 0 && Number(accountId) <= 0xffffffff;
  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    fetchDirectoryAccount(accountId, controller.signal, section).then(
      (data) => { if (!controller.signal.aborted) setRequest({ data }); },
      (error) => { if (!controller.signal.aborted) setRequest({ error }); },
    );
    return () => controller.abort();
  }, [accountId, section, validId, version]);
  if (!validId) return { error: { message: 'Invalid user ID.' } };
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

function Overview({ account }) {
  const { moderation } = account;
  const fields = [
    ['User ID', `#${account.id}`],
    ['Email address', account.email],
    ['Phone', account.phone ? `${account.phoneCode} ${account.phone}` : 'No phone saved'],
    ['Email verification', account.emailVerified ? 'Verified' : 'Unverified'],
    ['Sign-in method', PROVIDER_LABELS.get(account.authProvider) ?? 'Unknown'],
    ['Last sign-in', formatDateTime(account.lastLoginAt)],
    ['Joined', formatDateTime(account.createdAt)],
  ];
  if (moderation) fields.push(['Account status', moderation.deletedAt ? 'Deleted' : moderation.flaggedAt ? 'Flagged' : 'Current']);
  return (
    <section aria-labelledby="user-overview-heading" className={`${card} space-y-4 p-4 sm:p-6`}>
      <h2 id="user-overview-heading" className="text-base font-bold">Account details</h2>
      <Fields fields={fields} />
    </section>
  );
}

function humanize(value) {
  return String(value || '').replace(/[_-]/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function RecordList({ heading, description, children }) {
  return (
    <section className="min-w-0">
      <h3 className="text-sm font-bold">{heading}</h3>
      {description && <p className={`mt-1 text-xs ${muted}`}>{description}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Empty({ children }) {
  return <p className={`rounded-xl bg-slate-50 p-3 text-sm dark:bg-zinc-900/70 ${muted}`}>{children}</p>;
}

function Record({ title, description, detail, status, children }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 py-3">
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{title}</p>
        <p className={`mt-1 break-words text-xs ${muted}`}>{description}</p>
        {children}
      </div>
      {(detail || status) && <div className="text-right">
        {detail && <p className="whitespace-nowrap text-sm font-semibold tabular-nums">{detail}</p>}
        {status && <p className={`mt-0.5 text-xs font-medium ${muted}`}>{status}</p>}
      </div>}
    </li>
  );
}

function Learning({ tracks }) {
  return tracks.map(({ track, attempts, mocks }) => (
    <section key={track} className={`${card} space-y-4 p-4 sm:p-6`}>
      <h2 className="flex items-center gap-2 text-base font-bold">
        <BookOpen aria-hidden="true" className="size-4 text-cyan-700 dark:text-cyan-400" />
        {track === 'core' ? 'PTE Core' : 'PTE Academic'}
      </h2>
      <div className="grid gap-5 xl:grid-cols-2">
        <RecordList heading="Recent saved attempts" description="Up to 8 attempts">
          {attempts.length ? <ul className={divider}>{attempts.map((attempt) => (
            <Record key={attempt.id} title={humanize(attempt.task)}
              description={`${humanize(attempt.skill)} · ${attempt.questionCode} · ${formatDateTime(attempt.savedAt)}`}
              detail={attempt.maxScore > 0 ? `${Number(attempt.score)} / ${Number(attempt.maxScore)}` : undefined}
              status={attempt.aiScored ? 'AI scored' : undefined} />
          ))}</ul> : <Empty>No saved attempts.</Empty>}
        </RecordList>
        <RecordList heading="Completed mocks" description="Up to 8 results">
          {mocks.length ? <ul className={divider}>{mocks.map((mock) => (
            <Record key={mock.id} title={mock.title} description={`${humanize(mock.mode)} · ${formatDateTime(mock.completedAt)}`}
              detail={mock.score == null ? undefined : `${mock.score} / 90`} status={mock.score == null ? 'Score unavailable' : 'Overall score'}>
              <dl className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {['speaking', 'writing', 'reading', 'listening'].filter((skill) => mock[skill] != null).map((skill) => (
                  <div key={skill} className="flex gap-1"><dt className={muted}>{humanize(skill)}</dt><dd className="font-semibold">{mock[skill]}</dd></div>
                ))}
              </dl>
            </Record>
          ))}</ul> : <Empty>No completed mocks.</Empty>}
        </RecordList>
      </div>
    </section>
  ));
}

function Billing({ billing }) {
  const { plan, payments, vouchers } = billing;
  return (
    <>
      <section className={`${card} space-y-4 p-4 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Subscription access</h2>
          <PlanBadge plan={plan} />
        </div>
        {plan.code ? <Fields fields={[
          ['Plan', plan.name || plan.code],
          ['Starts', formatDateTime(plan.startsAt)],
          ['Expires', formatDateTime(plan.expiresAt)],
        ]} /> : <Empty>No subscription on record.</Empty>}
      </section>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className={`${card} p-4 sm:p-6`}>
          <RecordList heading="Payment transactions" description="10 most recent, including archived transactions">
            {payments.length ? <ul className={divider}>{payments.map((payment) => (
              <Record key={payment.id} title={`Payment #${payment.id}`}
                description={`${payment.planCode} · ${humanize(payment.provider)} · ${formatDateTime(payment.createdAt)}`}
                detail={`${payment.currency} ${Number(payment.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                status={`${humanize(payment.status)}${payment.archivedAt ? ' · Archived' : ''}`} />
            ))}</ul> : <Empty>No payment transactions.</Empty>}
          </RecordList>
        </div>
        <div className={`${card} p-4 sm:p-6`}>
          <RecordList heading="Exam vouchers" description="10 most recent, including archived orders">
            {vouchers.length ? <ul className={divider}>{vouchers.map((voucher) => (
              <Record key={voucher.id} title={`${voucher.exam} · Order #${voucher.id}`}
                description={`${voucher.country} · ${formatDateTime(voucher.createdAt)}`}
                status={`${humanize(voucher.status)}${voucher.archivedAt ? ' · Archived' : ''}`}>
                {voucher.code && <code className="mt-2 inline-block max-w-full break-all rounded-md bg-slate-100 px-2 py-1 text-xs dark:bg-zinc-800">{voucher.code}</code>}
              </Record>
            ))}</ul> : <Empty>No exam voucher orders.</Empty>}
          </RecordList>
        </div>
      </div>
    </>
  );
}

function RemoteSection({ accountId, section }) {
  const request = useAccountSection(accountId, section);
  if (!request.data) return <SectionState request={request} label={section} />;
  return section === 'learning' ? <Learning tracks={request.data} /> : <Billing billing={request.data} />;
}

function Access({ account, onUpdated, onRolesSaved }) {
  const [editingRoles, setEditingRoles] = useState(false);
  const [notice, setNotice] = useState('');
  if (account.role === 'superadmin') {
    return <div className={`${card} p-5`}><Empty>This ApexPanel administrator account is protected.</Empty></div>;
  }

  const archived = Boolean(account.moderation?.deletedAt);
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
        {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      </div>
      <UserModerationPanel account={account} onUpdated={onUpdated} />
      {editingRoles && <UserRolesDialog user={account} onClose={() => setEditingRoles(false)} onSaved={(assignment) => {
        setEditingRoles(false);
        setNotice('Dashboard roles updated.');
        onRolesSaved(assignment);
      }} />}
    </div>
  );
}

export default function UserAccountProfile({ accountId, searchParams, canSeeBilling, canManageRoles, onDirectoryChanged }) {
  const request = useAccountSection(accountId);
  const account = request.data;
  const headingRef = useRef(null);
  const availableTabs = tabs.filter(({ id }) => (id !== 'billing' || canSeeBilling) && (id !== 'access' || canManageRoles));
  const requestedTab = searchParams.get('tab') || 'overview';
  const currentTab = availableTabs.some(({ id }) => id === requestedTab) ? requestedTab : 'overview';
  const listParams = new URLSearchParams(searchParams);
  listParams.delete('account');
  listParams.delete('tab');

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
                <span className={`text-xs font-semibold tabular-nums ${muted}`}>User #{account.id}</span>
                <ModerationBadges state={account.moderation} />
              </div>
            </>}
          </div>
        </div>
        {account && <nav aria-label="User account sections" className="flex flex-wrap gap-1 border-t border-slate-100 px-2 py-2 sm:px-4 dark:border-zinc-800">
          {availableTabs.map(({ id, label, Icon }) => {
            const next = new URLSearchParams(searchParams);
            if (id === 'overview') next.delete('tab');
            else next.set('tab', id);
            return (
              <Link key={id} to={`?${next}`} aria-current={id === currentTab ? 'page' : undefined}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-slate-100 aria-[current=page]:bg-cyan-500/10 aria-[current=page]:text-cyan-800 sm:px-3 sm:text-sm dark:hover:bg-zinc-800 dark:aria-[current=page]:text-cyan-300">
                <Icon aria-hidden="true" className="size-4" /> {label}
              </Link>
            );
          })}
        </nav>}
      </div>
      {!account ? <SectionState request={request} label="user account" /> : (
        <>
          {currentTab === 'overview' && <Overview account={account} />}
          {(currentTab === 'learning' || currentTab === 'billing') && <RemoteSection key={currentTab} accountId={accountId} section={currentTab} />}
          {currentTab === 'access' && <Access account={account}
            onUpdated={(moderation) => { request.update({ moderation }); onDirectoryChanged(); }}
            onRolesSaved={(assignment) => {
              if (typeof assignment?.isStaff === 'boolean') request.update({ isStaff: assignment.isStaff });
              else request.refresh();
              onDirectoryChanged();
            }} />}
        </>
      )}
    </section>
  );
}
