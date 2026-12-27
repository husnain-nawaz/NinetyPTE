import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, CalendarClock, Clock3, FolderLock, History, LifeBuoy, RefreshCw, UserRound, Wallet } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ListRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../backend/shared/learningRetention.js';
import { SUPPORT_LIMITS } from '../../backend/shared/supportWorkspace.js';
import { TAWK_INBOX_URL } from '../../backend/shared/siteSupport.js';
import { apiRequest } from '../services/adminApiRequest';
import { formatDateTime, PlanBadge, UserAvatar } from './UserIdentity';
import UserWorkspaceRecords, { workspaceUrl } from './UserWorkspaceRecords';
import { SupportDialog, SupportError } from './support/SupportDialog';
import { BUTTON, CARD, DANGER, FIELD, MUTED, PRIMARY, STATUS_LABELS, useSupportData } from './support/supportUi';

const reviewTabs = [
  { id: 'overview', label: 'Overview', Icon: UserRound },
  { id: 'archive', label: 'Archived learning', Icon: FolderLock },
  { id: 'support', label: 'Support case', Icon: LifeBuoy },
  { id: 'billing', label: 'Subscriptions', Icon: Wallet },
  { id: 'history', label: 'Reset history', Icon: History },
];
const paymentSections = ['payments'];
const dateTime = value => value ? formatDateTime(value) : '—';

export function RecoveryStatus({ record, ended = Date.parse(record.deadline) <= Date.now(), showReferralState = false }) {
  let label = 'Active';
  let tone = 'bg-cyan-100 text-cyan-900 dark:bg-cyan-950 dark:text-cyan-200';
  if (showReferralState && record.resetStatus === 'purged') {
    label = 'Purged';
    tone = 'bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200';
  } else if (record.restoredAt || record.resetStatus === 'restored') {
    label = 'Restored';
    tone = 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  } else if (record.declinedAt) {
    label = 'Declined';
    tone = 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200';
  } else if (record.resetStatus === 'restoring') {
    label = 'Restoring';
  } else if (ended || ['purging', 'purged'].includes(record.resetStatus)) {
    label = 'Expired';
    tone = 'bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200';
  } else if (showReferralState && record.resetStatus === 'hiding') {
    label = 'Processing';
  } else if (showReferralState && !record.caseId) {
    label = 'Awaiting referral';
    tone = 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  } else if (Date.parse(record.deadline) - Date.now() <= 86_400_000) {
    label = 'Due soon';
    tone = 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  }
  return <span className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>;
}

function Detail({ label, children }) {
  return <div className="min-w-0 space-y-1 break-words">
    <dt className="text-xs font-medium text-slate-600 dark:text-zinc-400">{label}</dt>
    <dd className="text-sm font-semibold">{children}</dd>
  </div>;
}

function timeLeft(milliseconds) {
  if (milliseconds <= 0) return 'Window closed';
  const total = Math.ceil(milliseconds / 60_000);
  const days = Math.floor(total / 1440);
  const hours = Math.floor(total / 60) % 24;
  return [days && `${days}d`, hours && `${hours}h`, `${total % 60}m`].filter(Boolean).join(' ') + ' left';
}

function ReviewSummary({ record, remaining, canRestore }) {
  return <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
    <section className={`${CARD} space-y-4`}>
      <h2 className="font-bold">Account details</h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Detail label="Account number">#{record.userId}</Detail>
        <Detail label="Account email">{record.email}</Detail>
        <Detail label="Account created">{dateTime(record.accountCreatedAt)}</Detail>
        <Detail label="Last sign-in">{dateTime(record.lastLoginAt)}</Detail>
        <Detail label="Phone">{record.phone?.trim() || '—'}</Detail>
        <Detail label="Email verification">{Number(record.emailVerified) ? 'Verified' : 'Unverified'}</Detail>
        <Detail label="Account access">{record.accountDeletedAt ? `Closed ${dateTime(record.accountDeletedAt)}`
          : Number(record.studentRestricted) ? `Restricted${record.studentRestrictedUntil ? ` until ${dateTime(record.studentRestrictedUntil)}` : ''}` : 'Active'}</Detail>
        <Detail label="Recorded subscription terms">{record.subscriptions?.total ?? 'Unavailable'}</Detail>
      </dl>
      {!record.accountDeletedAt && <Link className={BUTTON} to={`?view=users&account=${record.userId}`}>Open student profile <ArrowUpRight aria-hidden="true" className="size-4" /></Link>}
    </section>
    <section className={`${CARD} space-y-4`}>
      <div className="flex items-center gap-2"><CalendarClock aria-hidden="true" className="size-4 text-theme-primary" /><h2 className="font-bold">Recovery window</h2></div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Detail label={record.kind === 'profile' ? 'Profile cleared' : 'History reset'}>{dateTime(record.resetAt)}</Detail>
        <Detail label="Recovery deadline">{dateTime(record.deadline)}</Detail>
        <Detail label="Record retention">{record.eligibilityUnavailable ? 'Needs verification'
          : record.retainUntil && Date.parse(record.retainUntil) > Date.now()
            ? `Paid protection until ${dateTime(record.retainUntil)}` : 'Six months per record'}</Detail>
        <Detail label="Eligibility">{record.restoredAt ? 'Restored' : record.declinedAt ? 'Declined'
          : remaining <= 0 ? 'Window closed' : canRestore ? 'Ready for review' : 'Requires review'}</Detail>
      </dl>
      <p className={MUTED}>{record.kind === 'profile'
        ? 'Profile recovery reinstates account access and restores eligible learning records. Learning history reset separately keeps its own deadline.'
        : 'A reset hides prior practice, scores, recordings and community history. Recovery requires a verified Tawk request and staff approval. Records can expire before the reset deadline.'}</p>
    </section>
    <section className={`${CARD} space-y-2 lg:col-span-2`}>
      <h2 className="font-bold">Referral from Support · Case #{record.caseId}</h2>
      <p className={MUTED}>{record.referredBy || 'Support agent'} · {dateTime(record.referredAt)}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{record.reason}</p>
    </section>
  </div>;
}

function ArchiveSection({ record, path, open }) {
  const archivePath = `${path}/archive`;
  const { data: counts, pending, error } = useSupportData(open ? archivePath : null);
  if (!open) return <section className={CARD}><h2 className="font-bold">Archived learning</h2>
    <p className={MUTED}>Record inspection is available while the referral is open and the recovery deadline is active.</p></section>;
  return <div className="space-y-4">
    <section className={`${CARD} flex flex-wrap items-center justify-between gap-3`}>
      <div><h2 className="font-bold">Archived learning</h2>
        <p className={MUTED}>Records still eligible under current retention for reset #{record.resetId}.</p></div>
      {pending ? <ListRowsSkeleton label="Loading archive counts" count={1} className="min-w-40" /> : counts &&
        <p className="text-sm font-semibold tabular-nums">{Object.values(counts).reduce((sum, count) => sum + count, 0).toLocaleString()} archived records</p>}
    </section>
    <SupportError>{error?.message}</SupportError>
    <UserWorkspaceRecords account={{ id: record.userId }} tab="learning" recovery archivePath={archivePath} archiveCounts={counts} />
  </div>;
}

function CaseActivity({ path }) {
  const { data, pending, error } = useSupportData(`${path}/case-activity`);
  const [older, setOlder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const nextBefore = older ? older.nextBefore : data?.nextBefore;

  async function loadOlder() {
    setBusy(true);
    setIssue('');
    try {
      const page = await apiRequest(`${path}/case-activity?before=${nextBefore}`);
      setOlder(previous => ({ ...page, items: [...(previous?.items || []), ...page.items] }));
    } catch (failure) {
      setIssue(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className={`${CARD} space-y-3`}>
    <h2 className="font-bold">Case activity and internal notes</h2>
    <SupportError>{error?.message || issue}</SupportError>
    {pending && <ListRowsSkeleton label="Loading case activity" />}
    {data?.items.length === 0 && <p className={MUTED}>No linked case activity is available.</p>}
    {Boolean(data?.items.length) && <ol className="divide-y divide-slate-200 dark:divide-zinc-800">
      {[...data.items, ...(older?.items || [])].map(event => <li key={event.id} className="space-y-1 py-3">
        <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
          {event.kind === 'note' ? 'Internal note' : 'Activity'} · {event.authorName || `Account #${event.authorId}`} · {dateTime(event.createdAt)}
        </p>
        <p className="whitespace-pre-wrap break-words text-sm">{event.body}</p>
      </li>)}
    </ol>}
    {busy && <ListRowsSkeleton count={2} label="Loading older case activity" />}
    {nextBefore && <button type="button" className={BUTTON} disabled={busy} onClick={loadOlder}>Load older activity</button>}
  </section>;
}

function RecoveryCaseStatus({ record, path, onUpdated }) {
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  if (!record.caseMatches || record.caseVersion == null) return null;

  async function save(event) {
    event.preventDefault();
    if (busy || status === record.caseStatus || !reason.trim()) return;
    setBusy(true);
    setIssue('');
    try {
      await apiRequest(`${path}/case-status`, {
        method: 'PATCH', body: JSON.stringify({ status, reason: reason.trim(), version: record.caseVersion }),
      });
      setStatus('');
      onUpdated();
    } catch (failure) {
      setIssue(failure.message);
      if (failure.status === 409) onUpdated(false);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className={BUTTON} onClick={() => { setReason(''); setIssue(''); setStatus(record.caseStatus); }}>
      Change case status
    </button>
    {status && <SupportDialog title="Change Support case status" busy={busy} onClose={() => setStatus('')}>
      <form onSubmit={save} className="space-y-3">
        <label className="block text-sm font-semibold">New case status
          <select className={FIELD} value={status} onChange={event => setStatus(event.target.value)} disabled={busy}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">Reason for status change
          <textarea className={FIELD} rows={3} required maxLength={SUPPORT_LIMITS.statusReason} value={reason}
            onChange={event => setReason(event.target.value)} disabled={busy} />
        </label>
        <SupportError>{issue}</SupportError>
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} disabled={busy} onClick={() => setStatus('')}>Cancel</button>
          <button type="submit" className={PRIMARY} disabled={busy || status === record.caseStatus || !reason.trim()}>Save case status</button>
        </div>
      </form>
    </SupportDialog>}
  </>;
}

function SupportEvidence({ record, path, onCaseUpdated }) {
  return <div className="space-y-4">
    <section className={`${CARD} space-y-4`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Support case #{record.caseId}</h2>
        <div className="flex flex-wrap gap-2">
          <a href={TAWK_INBOX_URL} target="_blank" rel="noreferrer" className={BUTTON}>Open Tawk inbox <ArrowUpRight aria-hidden="true" className="size-4" /></a>
          <RecoveryCaseStatus record={record} path={path} onUpdated={onCaseUpdated} />
        </div>
      </header>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label="Referred by">{record.referredBy || 'Support agent'}</Detail>
        <Detail label="Referred at">{dateTime(record.referredAt)}</Detail>
        {record.caseCreatedAt && <Detail label="Case opened">{record.caseCreatedBy || 'Staff'} · {dateTime(record.caseCreatedAt)}</Detail>}
        <Detail label="Case email">{record.caseEmail || '—'}</Detail>
        <Detail label="Tawk conversation reference">{record.tawkReference || '—'}</Detail>
        <Detail label="Case status">{record.caseStatus ? STATUS_LABELS[record.caseStatus] : 'Unavailable'}</Detail>
        {record.caseResolvedOn && <Detail label="Case resolved">{record.caseResolvedBy || 'Staff'} · {record.caseResolvedOn}</Detail>}
        <Detail label="Recovery check">{record.caseMatches ? 'Case and account email match' : 'Review case details before restoring'}</Detail>
      </dl>
      <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-800/60">
        <h3 className="text-sm font-bold">Agent’s recovery reason</h3>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{record.reason}</p>
      </div>
      {record.caseTitle && <div><h3 className="text-sm font-bold">{record.caseTitle}</h3>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{record.caseSummary}</p></div>}
      {record.caseResolution && <div><h3 className="text-sm font-bold">Case resolution</h3>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{record.caseResolution}</p></div>}
    </section>
    <CaseActivity key={record.caseVersion ?? record.caseEmail} path={path} />
  </div>;
}

function PageSteps({ label, page, totalPages, busy, change }) {
  return totalPages > 1 && <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-zinc-800">
    <span className={MUTED}>Page {page} of {totalPages}</span>
    <div className="flex gap-2">
      <button type="button" className={BUTTON} disabled={page <= 1 || busy} onClick={() => change(page - 1)}>Previous</button>
      <button type="button" className={BUTTON} disabled={page >= totalPages || busy} onClick={() => change(page + 1)}>Next</button>
    </div>
  </nav>;
}

function SubscriptionHistory({ path, record, canSeeBilling }) {
  const [page, setPage] = useState(1);
  const initial = record.subscriptions;
  const { data, pending, error } = useSupportData(page === 1 ? null : `${path}?subscriptionPage=${page}`);
  const subscriptions = page === 1 ? initial : data?.subscriptions;
  const account = { id: record.userId };
  return <div className="space-y-4">
    <section className={`${CARD} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Subscription history ({initial.total})</h2>
        <PlanBadge plan={initial.plan} /></div>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Detail label="Current or most recent plan">{initial.plan.name || initial.plan.code || 'Free account'}</Detail>
        <Detail label="Plan starts">{dateTime(initial.plan.startsAt)}</Detail>
        <Detail label="Plan expires">{dateTime(initial.plan.expiresAt)}</Detail>
      </dl>
      <SupportError>{error?.message}</SupportError>
      {pending ? <ListRowsSkeleton label="Loading subscription history" /> : Boolean(subscriptions?.items.length) &&
        <ul className="divide-y divide-slate-200 dark:divide-zinc-800">
          {subscriptions.items.map(term => <li key={term.id} className="grid gap-2 py-3 sm:grid-cols-3">
            <div><p className="text-sm font-semibold">{term.name || term.code}</p><p className={MUTED}>{term.status}</p></div>
            <dl><Detail label="Recorded">{dateTime(term.createdAt)}</Detail></dl>
            <dl><Detail label="Plan dates">{dateTime(term.startsAt)} – {dateTime(term.expiresAt)}</Detail></dl>
          </li>)}
        </ul>}
      <PageSteps label="Subscription pages" page={subscriptions?.page ?? page} totalPages={initial.totalPages} busy={pending} change={setPage} />
    </section>
    {canSeeBilling && <div className="space-y-2"><h2 className="font-bold">Payment history</h2>
      <UserWorkspaceRecords account={account} tab="billing" sectionIds={paymentSections} workspacePath={path} /></div>}
  </div>;
}

function ResetHistory({ path, record }) {
  const [page, setPage] = useState(1);
  const { data, pending, error } = useSupportData(`${path}/history?page=${page}`);
  return <section className={`${CARD} space-y-4`}>
    <h2 className="font-bold">Account reset history</h2>
    <SupportError>{error?.message}</SupportError>
    {pending && <ListRowsSkeleton label="Loading reset history" />}
    {data?.items.map(item => <article key={item.resetId} className={`space-y-3 rounded-xl border p-3.5 sm:p-4 ${item.resetId === record.resetId ? 'border-theme-primary/40' : 'border-slate-200 dark:border-zinc-800'}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{item.kind === 'profile' ? 'Profile deletion' : 'Learning reset'} #{item.resetId}</h3><RecoveryStatus record={item} />
      </header>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label={item.kind === 'profile' ? 'Deletion requested' : 'Reset requested'}>{dateTime(item.resetAt)}</Detail>
        <Detail label="Recovery deadline">{dateTime(item.deadline)}</Detail>
        {item.caseId && <Detail label={`Case #${item.caseId} referred`}>{dateTime(item.referredAt)} · {item.referredBy || 'Support agent'}</Detail>}
        {item.restoredAt && <Detail label="Restored">{dateTime(item.restoredAt)} · {item.restoredBy || item.recoveryReference || 'Staff'}</Detail>}
        {item.declinedAt && <Detail label="Declined">{dateTime(item.declinedAt)} · {item.declinedBy || 'Staff'}</Detail>}
        {item.resetStatus === 'purged' && <Detail label="Permanent purge">{item.purgedAt ? dateTime(item.purgedAt) : 'Completed'}</Detail>}
      </dl>
      {item.declineReason && <p className="whitespace-pre-wrap break-words text-sm">{item.declineReason}</p>}
    </article>)}
    <PageSteps label="Reset history pages" page={data?.page ?? page} totalPages={data?.totalPages} busy={pending} change={setPage} />
  </section>;
}

const decisionLabels = { approved: 'Recovery approved', declined: 'Recovery declined', reopened: 'Referral reopened' };

function DecisionHistory({ path }) {
  const [page, setPage] = useState(1);
  const { data, pending, error } = useSupportData(`${path}/decisions?page=${page}`);
  return <section className={`${CARD} space-y-3`}>
    <h2 className="font-bold">Recovery decisions</h2>
    <SupportError>{error?.message}</SupportError>
    {pending && <ListRowsSkeleton label="Loading recovery decisions" />}
    {data?.items.length === 0 && <p className={MUTED}>No Recovery decisions have been recorded for this referral.</p>}
    {Boolean(data?.items.length) && <ol className="divide-y divide-slate-200 dark:divide-zinc-800">
      {data.items.map(item => <li key={item.id} className="space-y-1 py-3">
        <p className="text-sm font-semibold">{decisionLabels[item.action]}</p>
        <p className={MUTED}>{item.actorName || `Account #${item.actorId}`} · {dateTime(item.createdAt)}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{item.reason}</p>
      </li>)}
    </ol>}
    <PageSteps label="Recovery decision pages" page={data?.page ?? page} totalPages={data?.totalPages} busy={pending} change={setPage} />
  </section>;
}

export default function LearningRecoveryReview({ resetId, canSeeBilling }) {
  const [params, setParams] = useSearchParams();
  const path = `/api/learning-data/recovery/${resetId}`;
  const [revision, setRevision] = useState(0);
  const { data: record, error, pending } = useSupportData(path, revision, true);
  const requested = params.get('reviewTab');
  const tab = reviewTabs.some(item => item.id === requested) ? requested : 'overview';
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now);
  const deadline = Date.parse(record?.deadline);
  const remaining = deadline - now;
  const open = Boolean(record?.canReview && remaining > 0);
  const canRestore = open && record.canRestore;
  const isDecline = action === 'decline';
  const isReopen = action === 'reopen';
  const canReopen = Boolean(record?.declinedAt && record.resetStatus === 'pending' && record.caseMatches && record.accountEligible && remaining > 0);
  const canDecide = isReopen ? canReopen : isDecline ? open : canRestore;
  const profile = record?.kind === 'profile';
  const purgedProfile = profile && !record.userId;

  useEffect(() => {
    if (!(record?.canReview || record?.declinedAt) || !Number.isFinite(deadline) || deadline <= Date.now()) return;
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    const end = setTimeout(() => { setNow(Date.now()); setRevision(value => value + 1); }, Math.max(0, deadline - Date.now()));
    return () => { clearInterval(tick); clearTimeout(end); };
  }, [record?.canReview, record?.declinedAt, deadline]);

  function reviewUrl(next) {
    const updated = new URLSearchParams(workspaceUrl(params).slice(1));
    if (!next) updated.delete('review');
    if (next && next !== 'overview') updated.set('reviewTab', next);
    else updated.delete('reviewTab');
    return `?${updated}`;
  }

  function prepareDecision(next) {
    setIssue('');
    setReason('');
    setAction(next);
  }

  async function decide(event) {
    event.preventDefault();
    if (busy || !canDecide || !reason.trim()) return;
    setBusy(true);
    setIssue('');
    try {
      await apiRequest(`${path}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ confirmation: isReopen ? 'REOPEN' : isDecline ? 'DECLINE' : 'RESTORE', reason: reason.trim() }),
      });
      setAction('');
      setNotice(isReopen ? 'Recovery referral reopened.' : isDecline ? 'Recovery referral declined.'
        : profile ? 'Profile restored.' : 'Learning history restored.');
      setParams(reviewUrl('history'));
      setRevision(value => value + 1);
    } catch (failure) {
      setIssue(failure.message);
      if (failure.status === 409) setRevision(value => value + 1);
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Link to={reviewUrl(null)} className={BUTTON}><ArrowLeft aria-hidden="true" className="size-4" />
        {params.get('recoveryList') === 'users' ? 'Back to Recovery users' : 'Recovery queue'}</Link>
      <button type="button" className={BUTTON} disabled={busy} aria-label="Refresh recovery review" onClick={() => setRevision(value => value + 1)}>
        <RefreshCw aria-hidden="true" className={`size-4 ${pending ? 'motion-safe:animate-spin' : ''}`} />
        <span className="hidden sm:inline">Refresh review</span>
      </button>
    </div>
    <SupportError>{error?.message}</SupportError>
    {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{notice}</p>}
    {!record && pending ? <div className={CARD}><ListRowsSkeleton label="Loading recovery review" /></div> : record && <>
      <header className={`${CARD} flex flex-wrap items-start justify-between gap-4`}>
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar account={record} className="size-12 text-base sm:size-14" />
          <div className="min-w-0">
            <p className={MUTED}>{record.caseId ? `Case #${record.caseId} · ` : ''}{profile ? 'Profile deletion' : 'Learning reset'} #{record.resetId}</p>
            <h1 className="break-words text-2xl font-extrabold tracking-tight sm:text-3xl">{record.name}</h1>
            <p className="break-all text-sm text-slate-600 dark:text-zinc-400">{record.email}</p>
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2"><RecoveryStatus record={record} ended={remaining <= 0} />
            {record.canReview && <span className="flex items-center gap-1.5 text-sm font-semibold tabular-nums">
              <Clock3 aria-hidden="true" className="size-4" /> {timeLeft(remaining)}</span>}
          </div>
          {open && <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BUTTON} disabled={busy || pending} onClick={() => prepareDecision('decline')}>Decline recovery</button>
            <button type="button" className={PRIMARY} disabled={busy || pending || !canRestore}
              onClick={() => prepareDecision('restore')}>{profile ? 'Restore profile data' : 'Restore learning history'}</button>
          </div>}
          {canReopen && <button type="button" className={PRIMARY} disabled={busy || pending}
            onClick={() => prepareDecision('reopen')}>Reopen referral</button>}
        </div>
        {open && !canRestore && <p className={`${MUTED} w-full`}>{!record.accountEligible ? 'The account is outside this recovery state.'
          : !record.caseMatches ? 'Verify the linked Support case, account email and Tawk reference before restoring.'
            : record.eligibilityUnavailable ? 'Unable to verify eligible records. Refresh the review to try again.'
              : 'No learning records remain within retention.'}</p>}
      </header>
      <nav aria-label="Recovery review sections" className="flex flex-wrap gap-2">
        {reviewTabs.filter(({ id }) => !purgedProfile || ['overview', 'history'].includes(id)).map(({ id, label, Icon }) => <Link key={id} to={reviewUrl(id)} aria-current={tab === id ? 'page' : undefined}
          className={tab === id ? PRIMARY : BUTTON}><Icon aria-hidden="true" className="size-4" />{label}</Link>)}
      </nav>
      {purgedProfile && tab !== 'history' && <p className={`${CARD} ${MUTED}`}>Permanent deletion completed {dateTime(record.purgedAt)}.</p>}
      {!purgedProfile && tab === 'overview' && <ReviewSummary record={record} remaining={remaining} canRestore={canRestore} />}
      {!purgedProfile && tab === 'archive' && <ArchiveSection record={record} path={path} open={open && record.accountEligible} />}
      {!purgedProfile && tab === 'support' && <SupportEvidence record={record} path={path} onCaseUpdated={(saved = true) => {
        if (saved) setNotice('Support case status updated.');
        setRevision(value => value + 1);
      }} />}
      {!purgedProfile && tab === 'billing' && (record.subscriptions
        ? <SubscriptionHistory path={path} record={record} canSeeBilling={canSeeBilling} />
        : <SupportError>Subscription history is temporarily unavailable. Refresh the review to try again.</SupportError>)}
      {tab === 'history' && <div className="space-y-4" key={revision}>
        {!purgedProfile && <DecisionHistory path={path} />}
        <ResetHistory path={path} record={record} />
        {!purgedProfile && record.caseMatches && <CaseActivity path={path} />}
      </div>}
      {action && <SupportDialog title={isReopen ? 'Reopen referral?' : isDecline ? 'Decline recovery?' : profile ? 'Restore profile data?' : 'Restore learning history?'}
        busy={busy} onClose={() => setAction('')}>
        <form className="space-y-3" onSubmit={decide}>
          <p className={MUTED}>{isReopen ? 'The referral returns to Active. The original recovery deadline still applies.'
            : isDecline ? 'The referral moves to Closed. Automatic expiry remains scheduled.'
            : profile ? (record.replacementUserId ? `Restore eligible profile data for ${record.name}. New activity and purchases will be kept.`
              : `Restore sign-in access and eligible learning records for ${record.name}.`)
              : `Eligible original records will return to ${record.name}’s learning history.`}</p>
          <label className="block text-sm font-semibold">Decision reason
            <textarea className={FIELD} rows={3} value={reason} onChange={event => setReason(event.target.value)}
              required maxLength={LEARNING_RECOVERY_REASON_LIMIT} disabled={busy} />
          </label>
          {!canDecide && <p className={MUTED}>This referral is no longer available for this action.</p>}
          <SupportError>{issue}</SupportError>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BUTTON} disabled={busy} onClick={() => setAction('')}>Cancel</button>
            <button type="submit" className={isDecline ? DANGER : PRIMARY} disabled={busy || pending || !canDecide || !reason.trim()}>
              {busy ? 'Saving…' : isReopen ? 'Confirm reopen' : isDecline ? 'Confirm decline' : 'Confirm restore'}
            </button>
          </div>
        </form>
      </SupportDialog>}
    </>}
  </div>;
}
