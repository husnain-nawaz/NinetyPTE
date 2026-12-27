import { useEffect, useState } from 'react';
import { Eye, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ListRowsSkeleton, LoadingNumber, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../backend/shared/learningRetention.js';
import { apiRequest } from '../services/adminApiRequest';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { TablePagination, TableViewport } from './PaginatedTable';
import { SupportDialog, SupportError } from './support/SupportDialog';
import { BUTTON, CARD, DANGER, FIELD, MUTED, PRIMARY, useSupportData } from './support/supportUi';

const endpoint = '/api/learning-data/recovery';
const views = { active: 'Active', restored: 'Restored', closed: 'Closed' };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const dateTime = value => value ? dateFormat.format(new Date(value)) : '—';
const cell = 'px-3 py-3 align-top';

function Detail({ label, children }) {
  return <div className="min-w-0 space-y-1 break-words">
    <dt className="text-xs font-semibold text-slate-600 dark:text-zinc-400">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>;
}

function SubscriptionHistory({ path, initial }) {
  const [page, setPage] = useState(1);
  const { data, pending, error } = useSupportData(page === 1 ? null : `${path}?subscriptionPage=${page}`);
  const records = page === 1 ? initial : data?.subscriptions;
  const plan = initial.plan;

  return <section className="space-y-3" aria-label="Subscription history">
    <h3 className="font-bold">Subscriptions <span className={MUTED}>({initial.total})</span></h3>
    <dl className="grid gap-3 sm:grid-cols-3">
      <Detail label="Current or most recent plan">{plan.name || plan.code || 'Free'} · {plan.status}</Detail>
      <Detail label="Plan starts">{dateTime(plan.startsAt)}</Detail>
      <Detail label="Plan expires">{dateTime(plan.expiresAt)}</Detail>
    </dl>
    <SupportError>{error?.message}</SupportError>
    {pending ? <ListRowsSkeleton label="Loading subscriptions" count={3} /> : Boolean(records?.items.length) &&
      <ul className="divide-y divide-slate-200 dark:divide-zinc-800">
        {records.items.map(term => <li key={term.id} className="grid gap-2 py-3 sm:grid-cols-3">
          <div><p className="text-sm font-semibold">{term.name || term.code}</p><p className={MUTED}>{term.status}</p></div>
          <dl><Detail label="Recorded">{dateTime(term.createdAt)}</Detail></dl>
          <dl><Detail label="Plan dates">{dateTime(term.startsAt)} – {dateTime(term.expiresAt)}</Detail></dl>
        </li>)}
      </ul>}
    {initial.totalPages > 1 && <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={BUTTON} disabled={page <= 1 || pending} onClick={() => setPage(page - 1)}>Previous</button>
      <span className={MUTED}>Page {page} of {initial.totalPages}</span>
      <button type="button" className={BUTTON} disabled={page >= initial.totalPages || pending} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </section>;
}

function RecoveryReview({ resetId, onClose, onDecided }) {
  const path = `${endpoint}/${resetId}`;
  const { data: record, error } = useSupportData(path);
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState(false);
  const isDecline = action === 'decline';

  async function decide(event) {
    event.preventDefault();
    if (busy || (isDecline && !reason.trim())) return;
    setBusy(true);
    setIssue('');
    try {
      await apiRequest(`${path}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ confirmation: isDecline ? 'DECLINE' : 'RESTORE', ...(isDecline && { reason: reason.trim() }) }),
      });
      onDecided(isDecline ? 'Recovery referral declined.' : 'Learning history restored.');
    } catch (failure) {
      setIssue(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <SupportDialog title={record ? `Recovery review · ${record.name}` : 'Recovery review'} onClose={onClose} busy={busy} fixedHeight>
    {error ? <SupportError>{error.message}</SupportError> : !record ? <ListRowsSkeleton label="Loading recovery details" /> : <>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">Student account #{record.userId}</h3>
          <Link className={BUTTON} to={`?view=users&account=${record.userId}&tab=learning${record.canRestore ? '&recovery=1' : ''}`}>
            {record.canRestore ? 'Inspect reset records' : 'Open student profile'}
          </Link>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Detail label="Account email">{record.email}</Detail>
          <Detail label="Account created">{dateTime(record.accountCreatedAt)}</Detail>
          <Detail label="Last sign-in">{dateTime(record.lastLoginAt)}</Detail>
          <Detail label="Account access">{record.accountDeletedAt ? `Deleted ${dateTime(record.accountDeletedAt)}`
            : Number(record.studentRestricted) ? `Restricted${record.studentRestrictedUntil ? ` until ${dateTime(record.studentRestrictedUntil)}` : ''}` : 'Active'}</Detail>
          <Detail label="History reset">{dateTime(record.resetAt)}</Detail>
          <Detail label="Recovery deadline">{dateTime(record.deadline)}</Detail>
        </dl>
      </section>
      <section className="space-y-3 border-y border-slate-200 py-4 dark:border-zinc-800">
        <h3 className="font-bold">Support case #{record.caseId}</h3>
        <dl className="space-y-3">
          <Detail label="Referred by">{record.referredBy || 'Support agent'} · {dateTime(record.referredAt)}</Detail>
          <Detail label="Agent’s recovery reason"><p className="whitespace-pre-wrap">{record.reason}</p></Detail>
          {record.caseTitle && <Detail label={record.caseTitle}><p className="whitespace-pre-wrap">{record.caseSummary}</p></Detail>}
          {record.caseEmail && <Detail label="Email on case">{record.caseEmail}</Detail>}
          {record.tawkReference && <Detail label="Tawk conversation reference">{record.tawkReference}</Detail>}
        </dl>
      </section>
      <SubscriptionHistory path={path} initial={record.subscriptions} />
      {record.restoredAt && <p className={MUTED}>Restored {dateTime(record.restoredAt)} · {record.restoredBy || record.recoveryReference}</p>}
      {record.declinedAt && <div className="space-y-1">
        <p className={MUTED}>Declined {dateTime(record.declinedAt)}{record.declinedBy ? ` by ${record.declinedBy}` : ''}</p>
        <p className="whitespace-pre-wrap text-sm">{record.declineReason}</p>
      </div>}
      {record.canReview && <>
        {!record.canRestore && <p className={MUTED}>{record.accountDeletedAt ? 'The student account is deleted.'
          : !record.caseMatches ? 'Check the active Support case, its Tawk reference, and the student’s current account email.'
            : 'No learning records remain within the retention period.'}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3 dark:border-zinc-800">
          <button type="button" className={BUTTON} disabled={busy} onClick={() => { setIssue(''); setAction('decline'); }}>Decline recovery</button>
          <button type="button" className={PRIMARY} disabled={busy || !record.canRestore} onClick={() => { setIssue(''); setAction('restore'); }}>Restore learning history</button>
        </div>
      </>}
      {action && <SupportDialog title={isDecline ? 'Decline recovery?' : 'Restore learning history?'} busy={busy} onClose={() => setAction('')}>
        <form className="space-y-3" onSubmit={decide}>
          <p className={MUTED}>{isDecline ? 'The referral moves to Closed. Automatic expiry remains scheduled.' : `Eligible original records will return to ${record.name}’s learning history.`}</p>
          {isDecline && <label className="block text-sm font-semibold">Decision reason
            <textarea className={FIELD} rows={3} value={reason} onChange={event => setReason(event.target.value)}
              required maxLength={LEARNING_RECOVERY_REASON_LIMIT} disabled={busy} />
          </label>}
          <SupportError>{issue}</SupportError>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BUTTON} disabled={busy} onClick={() => setAction('')}>Cancel</button>
            <button type="submit" className={isDecline ? DANGER : PRIMARY} disabled={busy || (isDecline && !reason.trim())}>
              {isDecline ? 'Confirm decline' : 'Confirm restore'}
            </button>
          </div>
        </form>
      </SupportDialog>}
    </>}
  </SupportDialog>;
}

export default function LearningRecoveryPanel() {
  const [view, setView] = useState('active');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const { data, pending, error } = useSupportData(`${endpoint}?view=${view}&page=${page}&pageSize=${pageSize}`, revision);

  useEffect(() => {
    if (view !== 'active' || selected) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1);
    }, 30_000);
    return () => clearInterval(timer);
  }, [view, selected]);

  function selectView(next) {
    setView(next);
    setPage(1);
    setNotice('');
  }

  return <section className="space-y-4" aria-labelledby="recovery-heading">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <ApexPanelPageHeading id="recovery-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Recovery</ApexPanelPageHeading>
      <button type="button" className={BUTTON} aria-label="Refresh recovery queue" onClick={() => setRevision(value => value + 1)}>
        <RefreshCw aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Refresh</span>
      </button>
    </header>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Recovery views">
      {Object.entries(views).map(([id, label]) => <button key={id} type="button" className={view === id ? PRIMARY : BUTTON}
        aria-pressed={view === id} onClick={() => selectView(id)}>{label}</button>)}
    </div>
    {notice && <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{notice}</p>}
    <SupportError>{error?.message}</SupportError>
    <div className={CARD}>
      <h2 className="mb-3 font-bold">{views[view]} referrals <LoadingNumber loading={!data && pending} value={data?.total} className="ms-1 inline-block w-8" /></h2>
      <TableViewport label={`${views[view]} recovery referrals`} fitContent loading={pending && !data}>
        <table className="w-full min-w-[42rem] text-left text-sm">
          <thead className="bg-slate-50 text-xs dark:bg-zinc-800">
            <tr><th className={cell}>Student</th><th className={cell}>Support referral</th><th className={cell}>Recovery deadline</th>
              <th className={cell}>{view === 'restored' ? 'Restored' : view === 'closed' ? 'Outcome' : 'Referred'}</th><th className={cell}>Action</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
            {!data && pending ? <TableRowsSkeleton cells={['h-4 w-28', 'h-4 w-36', 'h-4 w-24', 'h-4 w-24', 'h-8 w-16']} /> : data?.items.map(row => <tr key={row.resetId}>
              <td className={cell}><p className="font-semibold">{row.name}</p><p className={MUTED}>{row.email}</p></td>
              <td className={cell}><p className="font-semibold">Case #{row.caseId}</p><p className="line-clamp-2 max-w-64 break-words">{row.reason}</p></td>
              <td className={cell}>{dateTime(row.deadline)}</td>
              <td className={cell}>{view === 'restored' ? dateTime(row.restoredAt) : view === 'closed'
                ? (row.declinedAt ? 'Declined' : 'Expired') : dateTime(row.referredAt)}</td>
              <td className={cell}><button type="button" className={BUTTON} aria-label={`Review ${row.name}`} onClick={() => setSelected(row.resetId)}>
                <Eye aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Review</span>
              </button></td>
            </tr>)}
          </tbody>
        </table>
      </TableViewport>
      {data && !data.items.length && <p className={`${MUTED} py-4`}>No {views[view].toLowerCase()} recovery referrals.</p>}
      <TablePagination label="Recovery pages" itemName="referral" data={data} page={data?.page ?? page} pageSize={pageSize}
        loading={pending} error={error} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
    </div>
    {selected && <RecoveryReview key={selected} resetId={selected} onClose={() => setSelected(null)}
      onDecided={message => { setSelected(null); setNotice(message); setRevision(value => value + 1); }} />}
  </section>;
}
