import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { DISCOUNT_AUDIENCES } from '../../backend/shared/discountAudience';
import { LoadingSkeleton, Shimmer, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { fetchDirectoryAccount, updateUserWorkspaceTicket } from '../services/apexPanelApi';
import { apiRequest } from '../services/adminApiRequest';
import AccountConfirmationDialog from './AccountConfirmationDialog';
import { TablePagination, TableViewport } from './PaginatedTable';
import { formatDateTime, PlanBadge } from './UserIdentity';

export const workspaceCard = 'rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]';
export const workspaceButton = 'inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-cyan-500 dark:border-zinc-700';
const muted = 'text-slate-600 dark:text-zinc-400';
const selectStyle = 'min-h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-900';
const tracks = ['core', 'academic'];
const skills = ['speaking', 'writing', 'reading', 'listening'];
const ticketStatuses = ['open', 'in_progress', 'resolved'];
const mockReports = { id: 'mock-reports', label: 'Mock reports', search: 'Blueprint, issue, or #ID', filters: { status: ['open', 'resolved'] } };

const views = {
  learning: [
    { id: 'practice', label: 'Practice attempts', search: 'Question code, task, or #ID', filters: { track: tracks, skill: skills } },
    { id: 'mocks', label: 'Mock sessions', search: 'Mock, blueprint, or #ID', filters: { track: tracks, status: ['in_progress', 'completed', 'abandoned'] } },
    { ...mockReports, requiresMockReview: true },
    { id: 'evaluations', label: 'AI evaluations', search: 'Task, reference, or #ID', filters: { track: tracks, skill: skills, type: ['practice', 'mock'] } },
    { id: 'progress', label: 'Daily progress', filters: { track: tracks } },
    { id: 'notes', label: 'Saved notes', search: 'Question code or #ID', private: true },
    { id: 'community', label: 'Community answers', search: 'Question code or #ID' },
  ],
  billing: [
    { id: 'subscriptions', label: 'Subscriptions', search: 'Plan code or #ID', filters: { status: ['active', 'scheduled', 'expired', 'cancelled'] } },
    { id: 'payments', label: 'Payments', search: 'Provider, reference, plan, or #ID', filters: { status: ['pending', 'paid', 'failed', 'refunded'], visibility: ['current', 'archived'] } },
    { id: 'vouchers', label: 'Exam vouchers', search: 'Exam, voucher code, or #ID', filters: { status: ['pending', 'issued', 'used', 'cancelled'], visibility: ['current', 'archived'] } },
    { id: 'discount-redemptions', label: 'Discount history', search: 'Coupon, promotion, or reference', filters: { status: ['confirmed', 'voided'] } },
  ],
  support: [
    { id: 'tickets', label: 'Support tickets', search: 'Subject, category, or #ID', filters: { status: ticketStatuses } },
    { id: 'question-reports', label: 'Question reports', search: 'Question code, reason, or #ID', filters: { status: ['open', 'resolved'] } },
    mockReports,
    { id: 'notifications', label: 'Notifications', search: 'Title or #ID', filters: { status: ['unread', 'read'] } },
    { id: 'referrals', label: 'Referrals', filters: { status: ['pending', 'credited'] } },
  ],
  access: [
    { id: 'sign-ins', label: 'Sign-in history' },
    { id: 'admin-history', label: 'Admin activity' },
  ],
};

const archiveViews = [
  ...views.learning,
  { id: 'recordings', label: 'Voice recordings' },
  { id: 'skill-progress', label: 'Skill analytics', filters: { track: tracks } },
  { id: 'voice-pitch', label: 'Voice pitch checks' },
  { id: 'appearances', label: 'Question appearances', filters: { track: tracks, skill: skills } },
  views.support.find(({ id }) => id === 'question-reports'),
];

const recordKeys = ['section', 'record', 'recordPage', 'recordSize', 'recordSearch', 'recordTrack', 'recordSkill', 'recordStatus', 'recordType', 'recordVisibility'];
const signInIpReasons = {
  proxy_only: 'Only the hosting proxy address was saved for this sign-in.',
  proxy_missing: 'The hosting proxy supplied no usable client IP for this sign-in.',
  not_recorded: 'This sign-in record contains no usable client IP.',
};
const label = (value) => String(value || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const filterKey = (key) => `record${label(key)}`;
const trackLabel = (track) => track === 'core' ? 'PTE Core' : 'PTE Academic';
const money = (amount, currency) => `${currency} ${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const secondsLabel = (seconds) => `${Math.floor(seconds / 60).toLocaleString()}m ${seconds % 60}s`;

export function workspaceUrl(params, tab, section, filters = {}) {
  const next = new URLSearchParams(params);
  for (const key of recordKeys) next.delete(key);
  if (tab === 'overview' || !tab) next.delete('tab');
  else next.set('tab', tab);
  if (tab !== 'learning') next.delete('recovery');
  if (section) next.set('section', section);
  for (const [key, value] of Object.entries(filters)) next.set(filterKey(key), value);
  return `?${next}`;
}

export function useWorkspaceRequest(accountId, path, apiUrl) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const scope = apiUrl ?? `${accountId}:${path}`;
  useEffect(() => {
    const controller = new AbortController();
    const request = apiUrl ? apiRequest(apiUrl, { signal: controller.signal }) : fetchDirectoryAccount(accountId, controller.signal, path);
    request.then((data) => {
      if (!controller.signal.aborted) setResult({ scope, revision, data });
    }, (error) => {
      if (!controller.signal.aborted) setResult({ scope, revision, error });
    });
    return () => controller.abort();
  }, [accountId, path, scope, revision, apiUrl]);
  const current = result?.scope === scope ? result : null;
  const pending = current?.revision !== revision;
  const state = !pending || (apiUrl && current?.data) ? current : { loading: true };
  return { ...state, pending, refresh: () => setRevision((current) => current + 1) };
}

export function WorkspaceLoad({ request, title }) {
  if (request.error) return (
    <div className={`${workspaceCard} space-y-3 p-4`}>
      <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{request.error.message}</p>
      <button type="button" onClick={request.refresh} className={`${workspaceButton} cursor-pointer`}>Try again</button>
    </div>
  );
  return (
    <LoadingSkeleton label={`Loading ${title.toLowerCase()}`} className={`${workspaceCard} space-y-3 p-5`}>
      <Shimmer className="h-6 w-40" />
      <Shimmer className="h-14" />
      <Shimmer className="h-14" />
    </LoadingSkeleton>
  );
}

const fieldNames = {
  id: 'Record ID', reference: 'Reference', date: 'Recorded at', type: 'Category', count: 'Count', status: 'Status',
  skill: 'Skill', track: 'Exam track', duration: 'Time spent', aiScored: 'Scoring', score: 'Score', model: 'Scoring model',
  completedAt: 'Completed at', startsAt: 'Starts', expiresAt: 'Expires', recordedStatus: 'Recorded status',
  planCode: 'Plan code', provider: 'Payment provider', amount: 'Amount', discount: 'Discount', archivedAt: 'Archived at',
  country: 'Country', code: 'Voucher code', sessionId: 'Mock session ID', actorId: 'Administrator / staff ID', client: 'Browser identification',
  referrerId: 'Referrer user ID', referredId: 'Invited user ID', addedRoles: 'Role IDs added', removedRoles: 'Role IDs removed',
  previousStatus: 'Previous status', newStatus: 'New status',
  redeemedAt: 'Redeemed at', totalLimit: 'Total limit at recording', perUserLimit: 'Per-user limit at recording',
  audience: 'Eligible accounts',
};

function titleFor(row, section) {
  if (section === 'referrals') return `Referral #${row.id}`;
  if (section === 'practice' || section === 'evaluations' || section === 'sign-ins' || section === 'admin-history' || section === 'mock-reports') return label(row.title);
  return row.title || `Record #${row.id}`;
}

function rowValue(row, section) {
  if (row.amount != null) return money(row.amount, row.currency);
  if (row.score != null) {
    const score = Number(row.score).toLocaleString(undefined, { maximumFractionDigits: 2 });
    if (section === 'progress') return `${score} avg`;
    return row.maxScore > 0 ? `${score} / ${Number(row.maxScore)}` : score;
  }
  if (row.count != null) return `${row.count} ${section === 'referrals' ? 'points' : section === 'community' ? 'likes' : 'attempts'}`;
  if (row.discount != null) return money(row.discount, 'PKR');
  return '';
}

function displayField(key, value, row, section) {
  if (key === 'audience') return DISCOUNT_AUDIENCES[value] ?? value;
  if (key === 'track') return trackLabel(value);
  if (key === 'id' || key.endsWith('Id')) return `#${value}`;
  if (key === 'date' || key.endsWith('At')) return formatDateTime(value);
  if (key === 'duration') return secondsLabel(value);
  if (key === 'aiScored') return Number(value) ? 'AI scored' : 'Other scoring';
  if (key === 'amount') return money(value, row.currency);
  if (key === 'discount') return money(value, 'PKR');
  if (key === 'score') return rowValue(row, section);
  if (Array.isArray(value)) return value.length ? value.map((item) => `#${item}`).join(', ') : 'None';
  if (['status', 'skill', 'mode', 'type', 'recordedStatus', 'previousStatus', 'newStatus'].includes(key)) return label(value);
  return String(value);
}

function Status({ value }) {
  const tone = ['paid', 'active', 'resolved', 'completed', 'issued', 'credited', 'read', 'confirmed'].includes(value)
    ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
    : ['archived', 'failed', 'cancelled', 'expired', 'abandoned', 'voided'].includes(value)
      ? 'bg-rose-500/10 text-rose-800 dark:text-rose-300'
      : 'bg-amber-500/10 text-amber-800 dark:text-amber-300';
  return <span className={`inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{label(value)}</span>;
}

function DetailText({ title, value }) {
  if (value == null || value === '' || (typeof value === 'object' && !Object.keys(value).length)) return null;
  return (
    <section className="min-w-0 space-y-2 rounded-xl border border-slate-200 p-3 dark:border-zinc-800">
      <h4 className="text-sm font-bold">{title}</h4>
      <ReportValues value={value} />
    </section>
  );
}

function ReportValues({ value, depth = 0 }) {
  if (value == null) return <span className={muted}>—</span>;
  if (typeof value !== 'object') return <span className={`whitespace-pre-wrap break-words text-sm ${muted}`}>{String(value)}</span>;
  if (depth >= 4) return <pre className={`max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs ${muted}`} tabIndex={0}>{JSON.stringify(value, null, 2)}</pre>;
  if (Array.isArray(value)) return (
    <ol className="list-decimal space-y-2 pl-5 text-sm">
      {value.map((item, index) => <li key={index} className="min-w-0 rounded-lg bg-slate-50 p-2 dark:bg-zinc-900">
        <ReportValues value={item} depth={depth + 1} />
      </li>)}
    </ol>
  );
  return <dl className="grid gap-2 sm:grid-cols-2">
    {Object.entries(value).map(([key, item]) => (
      <div key={key} className={`min-w-0 ${item && typeof item === 'object' ? 'sm:col-span-2' : ''}`}>
        <dt className="break-all text-xs font-semibold">{label(key)}</dt>
        <dd className="mt-0.5 min-w-0 [overflow-wrap:anywhere]"><ReportValues value={item} depth={depth + 1} /></dd>
      </div>
    ))}
  </dl>;
}

function TicketEditor({ accountId, record, onUpdated }) {
  const [next, setNext] = useState(record.status);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function save() {
    setConfirming(false);
    setSaving(true);
    setError(null);
    try {
      await updateUserWorkspaceTicket(accountId, record.id, { previousStatus: record.status, status: next });
      onUpdated();
    } catch (failure) {
      setError(failure);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-2 border-t border-slate-200 pt-4 dark:border-zinc-800">
      <h4 className="text-sm font-bold">Manage ticket</h4>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="New ticket status" value={next} onChange={(event) => setNext(event.target.value)} disabled={saving} className={selectStyle}>
          {ticketStatuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}
        </select>
        <button type="button" className={`${workspaceButton} cursor-pointer disabled:opacity-50`} aria-haspopup="dialog"
          disabled={saving || next === record.status || error?.status === 409} onClick={() => setConfirming(true)}>Update status</button>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error.message}
        {error.status === 409 && <button type="button" onClick={onUpdated} className="ml-2 cursor-pointer underline">Reload ticket</button>}
      </p>}
      {confirming && <AccountConfirmationDialog title="Change ticket status?"
        description={`Ticket #${record.id} will move from ${label(record.status)} to ${label(next)}.`}
        confirmLabel="Confirm status change" onCancel={() => setConfirming(false)} onConfirm={save} />}
    </section>
  );
}

function RecordDetail({ account, config, recordId, back, recovery, archivePath, workspacePath, searchParams }) {
  const mode = recovery ? '?recovery=1' : '';
  const recordPath = `${config.id}/${encodeURIComponent(recordId)}`;
  const endpoint = archivePath || workspacePath;
  const request = useWorkspaceRequest(account.id, `workspace/${recordPath}${mode}`, endpoint && `${endpoint}/${recordPath}`);
  const [notice, setNotice] = useState('');
  const [playRecording, setPlayRecording] = useState(false);
  const [mockQuestion, setMockQuestion] = useState(null);
  const titleRef = useRef(null);
  const row = request.data;
  const { id, status, title: _title, message, response, feedback, answers, enablingSkills, breakdown, hasRecording, ipStatus,
    currency: _currency, maxScore: _maxScore, code, ...fields } = row || {};
  const entries = Object.entries({ code, ...fields }).filter(([key, value]) =>
    (config.id === 'sign-ins' && key === 'reference') || (value != null && value !== ''));
  const mockRecordings = archivePath && config.id === 'mocks' && Array.isArray(answers)
    ? answers.filter((answer) => answer?.recordedAudio && Number.isInteger(answer.question)) : [];
  const relatedMock = archivePath
    ? `${workspaceUrl(searchParams, 'learning', 'mocks')}&record=${row?.sessionId}`
    : `?view=users&account=${account.id}&tab=learning&section=mocks&record=${row?.sessionId}${recovery ? '&recovery=1' : ''}`;
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.scrollIntoView({ block: 'nearest' });
  }, [id]);

  return (
    <div className="space-y-3">
      <Link className={workspaceButton} to={back}><ArrowLeft aria-hidden="true" className="size-4" /> Back to {config.label.toLowerCase()}</Link>
      {!row ? <WorkspaceLoad request={request} title="record" /> : (
        <article className={`${workspaceCard} space-y-4 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><p className={`text-xs font-semibold ${muted}`}>{config.label} · #{row.id}</p>
              <h3 ref={titleRef} tabIndex={-1} className="mt-1 break-words text-lg font-bold outline-none">{titleFor(row, config.id)}</h3>
            </div>
            {status && <Status value={status} />}
          </div>
          {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {entries.map(([key, value]) => {
              const isSignInIp = config.id === 'sign-ins' && key === 'reference';
              return (
                <div key={key} className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-zinc-900">
                  <dt className={`text-xs font-medium ${muted}`}>{isSignInIp ? 'IP address' : fieldNames[key] || label(key)}</dt>
                  <dd className="mt-1 break-words text-sm font-semibold [overflow-wrap:anywhere]">
                    {isSignInIp ? value || 'Unavailable' : displayField(key, value, row, config.id)}
                    {isSignInIp && !value && <span className={`mt-1 block text-xs font-normal ${muted}`}>{signInIpReasons[ipStatus] ?? signInIpReasons.not_recorded}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
          <DetailText title={config.id === 'notes' ? 'Saved note' : 'Message'} value={message} />
          <DetailText title="Saved response" value={response} />
          <DetailText title="Saved mock answers" value={answers} />
          <DetailText title="Scoring feedback" value={feedback} />
          <DetailText title="Enabling skills" value={enablingSkills} />
          <DetailText title="Evaluation breakdown" value={breakdown} />
          {config.id === 'mock-reports' && row.sessionId && <Link className={workspaceButton}
            to={relatedMock}>Open related mock session</Link>}
          {config.id === 'referrals' && <Link className={workspaceButton}
            to={`?view=users&account=${row.referrerId === account.id ? row.referredId : row.referrerId}`}>Open related user profile</Link>}
          {hasRecording && (playRecording ? (
            <audio controls preload="metadata" className="max-w-full"
              src={archivePath ? `${archivePath}/${recordPath}/recording` : `/api/auth/users/${account.id}/workspace/evaluations/${row.id}/recording${mode}`}
              aria-label="Saved student recording" />
          ) : <button type="button" onClick={() => setPlayRecording(true)} className={`${workspaceButton} cursor-pointer`}>Load saved recording</button>)}
          {mockRecordings.length > 0 && <section className="space-y-2">
            <h4 className="text-sm font-bold">Mock response recordings</h4>
            <div className="flex flex-wrap gap-2">
              {mockRecordings.map(({ question }) => <button key={question} type="button" className={workspaceButton}
                aria-pressed={mockQuestion === question} onClick={() => setMockQuestion(question)}>Question {question}</button>)}
            </div>
            {mockQuestion && <audio key={mockQuestion} controls preload="metadata" className="max-w-full"
              src={`${archivePath}/${recordPath}/recording?question=${mockQuestion}`} aria-label={`Mock question ${mockQuestion} recording`} />}
          </section>}
          {config.id === 'tickets' && !account.moderation?.deletedAt && <TicketEditor key={row.status} accountId={account.id} record={row}
            onUpdated={() => { setNotice('Latest ticket status loaded.'); request.refresh(); }} />}
        </article>
      )}
    </div>
  );
}

function RecordTable({ config, account, searchParams, onChange, recovery, archivePath, workspacePath }) {
  const signIns = config.id === 'sign-ins';
  const [search, setSearch] = useState(searchParams.get('recordSearch') || '');
  const filterValues = Object.fromEntries(Object.keys(config.filters || {}).map((key) => [key, searchParams.get(filterKey(key)) || '']));
  const pageSize = [10, 20, 50].includes(Number(searchParams.get('recordSize'))) ? Number(searchParams.get('recordSize')) : 20;
  const query = new URLSearchParams({ ...filterValues, search: searchParams.get('recordSearch') || '', pageSize, page: searchParams.get('recordPage') || 1 });
  if (recovery && !archivePath) query.set('recovery', '1');
  const endpoint = archivePath || workspacePath;
  const request = useWorkspaceRequest(account.id, `workspace/${config.id}?${query}`, endpoint && `${endpoint}/${config.id}?${query}`);
  const page = request.data?.page ?? 1;

  return (
    <section aria-label={config.label} className={`${workspaceCard} overflow-hidden`}>
      <form onSubmit={(event) => { event.preventDefault(); onChange({ recordSearch: search.trim(), recordPage: '' }); }}
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-zinc-800">
        {config.search && <>
          <label className="relative min-w-0 basis-48 flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-slate-500" />
            <input aria-label={`Search ${config.label.toLowerCase()}`} type="search" maxLength={120} value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder={config.search} className={`${selectStyle} w-full pl-8`} />
          </label>
          <button type="submit" className={`${workspaceButton} cursor-pointer`}>Search</button>
        </>}
        {Object.entries(config.filters || {}).map(([key, options]) => (
          <select key={key} className={selectStyle} aria-label={`Filter by ${key}`} value={filterValues[key]}
            onChange={(event) => onChange({ [filterKey(key)]: event.target.value, recordPage: '' })}>
            <option value="">{key === 'visibility' ? 'Current and archived' : `All ${key === 'status' ? 'statuses' : key + 's'}`}</option>
            {options.map((option) => <option key={option} value={option}>{key === 'track' ? trackLabel(option) : label(option)}</option>)}
          </select>
        ))}
        <button type="button" onClick={request.refresh} aria-label={`Refresh ${config.label.toLowerCase()}`} className={`${workspaceButton} cursor-pointer`}><RefreshCw aria-hidden="true" className="size-4" /></button>
      </form>
      {request.error ? <WorkspaceLoad request={request} title={config.label} /> : (
        <>
          <TableViewport label={`${config.label} table`} loading={request.loading} fitContent className="isolate">
            {request.loading && <p role="status" className="sr-only">Loading {config.label.toLowerCase()}</p>}
            <table className="w-full table-fixed text-left text-sm" aria-busy={Boolean(request.loading)}>
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs shadow-[0_1px_0_var(--color-slate-200)] dark:bg-zinc-900 dark:shadow-[0_1px_0_var(--color-zinc-800)]">
                <tr><th scope="col" className="px-3 py-3">{signIns ? 'Sign-in event' : 'Record'}</th>
                  <th scope="col" className={`hidden px-2 @xl:table-cell ${signIns ? 'w-44' : 'w-32'}`}>{signIns ? 'IP address' : 'Status / result'}</th>
                  <th scope="col" className="hidden w-36 px-2 @xl:table-cell">Recorded at</th>
                  <th scope="col" className="w-12 @md:w-24"><span className="sr-only">View record</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {request.loading ? <TableRowsSkeleton count={5} cells={['h-6 w-3/4', 'h-4 w-16', 'h-4 w-20', 'ml-auto size-4']}
                  cellClassName="h-16 px-3 py-2 nth-2:hidden nth-3:hidden @xl:nth-2:table-cell @xl:nth-3:table-cell" /> : (
                  request.data.items.length ? request.data.items.map((row) => {
                    const next = new URLSearchParams(searchParams);
                    next.set('section', config.id);
                    next.set('record', row.id);
                    const name = titleFor(row, config.id);
                    const status = row.archivedAt ? 'archived' : row.status;
                    const value = rowValue(row, config.id);
                    const ip = row.reference || (row.ipStatus === 'proxy_only' ? 'Proxy address only' : 'IP unavailable');
                    const secondary = [`#${row.id}`, row.track && trackLabel(row.track), row.skill && label(row.skill), !signIns && row.reference].filter(Boolean).join(' · ');
                    return <tr key={row.id} className="relative hover:bg-slate-50 dark:hover:bg-zinc-900">
                      <td className="min-w-0 p-3"><p className="break-words font-semibold [overflow-wrap:anywhere]">{name}</p>
                        <p className={`mt-1 break-words text-xs ${muted}`}>{secondary}</p>
                        <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs @xl:hidden ${muted}`}>
                          {signIns && <span className="break-all">{ip} ·</span>}
                          {status && <Status value={status} />}{value && <span className="font-semibold">{value}</span>} {formatDateTime(row.date)}
                        </div>
                      </td>
                      <td className="hidden px-2 @xl:table-cell">
                        {signIns ? (
                          <span className={`block break-words text-xs tabular-nums [overflow-wrap:anywhere] ${row.reference ? '' : muted}`}>{ip}</span>
                        ) : (
                          <>{status && <Status value={status} />}{value && <p className="mt-0.5 font-semibold tabular-nums">{value}</p>}</>
                        )}
                      </td>
                      <td className={`hidden px-2 text-xs @xl:table-cell ${muted}`}>{formatDateTime(row.date)}</td>
                      <td className="px-2 text-right"><Link to={`?${next}`} aria-label={`Open ${name} #${row.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-theme-primary after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset dark:text-theme-dark-accent">
                        <span className="hidden @md:inline">Open</span><ChevronRight aria-hidden="true" className="size-4" />
                      </Link></td>
                    </tr>;
                  }) : <tr><td colSpan={4} className={`px-4 py-10 text-center ${muted}`}>No matching records.</td></tr>
                )}
              </tbody>
            </table>
          </TableViewport>
          <TablePagination label={`${config.label} pages`} itemName="record" data={request.data} page={page} pageSize={pageSize}
            loading={request.loading} onPageChange={(value) => onChange({ recordPage: value })}
            onPageSizeChange={(value) => onChange({ recordSize: value, recordPage: '' })} />
        </>
      )}
    </section>
  );
}

export function WorkspacePlan({ plan }) {
  if (!plan) return <p className={`text-sm ${muted}`}>Subscription access is temporarily unavailable.</p>;
  return <div className="flex flex-wrap items-center justify-between gap-3">
    <div><p className="text-sm font-bold">{plan.name || plan.code || 'Free account'}</p>
      {plan.expiresAt && <p className={`mt-1 text-xs ${muted}`}>Expires {formatDateTime(plan.expiresAt)}</p>}
    </div><PlanBadge plan={plan} />
  </div>;
}

export default function UserWorkspaceRecords({ account, tab, canSeeLearningContent, canReviewMocks, recovery, archivePath, workspacePath, archiveCounts, sectionIds }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const available = (archivePath ? archiveViews : views[tab]).filter(({ id, private: privateView, requiresMockReview }) =>
    (!sectionIds || sectionIds.includes(id)) && (recovery || ((!privateView || canSeeLearningContent) && (!requiresMockReview || canReviewMocks))));
  const config = available.find(({ id }) => id === searchParams.get('section')) || available[0];
  const recordId = searchParams.get('record');
  const back = new URLSearchParams(searchParams);
  back.delete('record');
  function onChange(changes) {
    const next = new URLSearchParams(searchParams);
    next.set('section', config.id);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, String(value));
      else next.delete(key);
    }
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  }
  return (
    <section aria-label={recovery ? 'Recoverable learning records' : `${label(tab)} records`} className="space-y-3">
      {available.length > 1 && <nav aria-label={`${label(tab)} history sections`} className="flex flex-wrap gap-2">
        {available.map(({ id, label: text }) => (
          <Link key={id} to={workspaceUrl(searchParams, tab, id)} aria-current={id === config.id ? 'page' : undefined}
            className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold aria-[current=page]:border-theme-primary aria-[current=page]:bg-theme-accent-soft aria-[current=page]:text-theme-primary dark:border-zinc-700 dark:bg-zinc-900 dark:aria-[current=page]:text-theme-dark-accent">
            {text}{archiveCounts && <span className="ms-1 tabular-nums">{archiveCounts[id] ?? 0}</span>}
          </Link>
        ))}
      </nav>}
      {recordId ? <RecordDetail key={`${config.id}:${recordId}`} account={account} config={config} recordId={recordId}
        back={`?${back}`} recovery={recovery} archivePath={archivePath} workspacePath={workspacePath} searchParams={searchParams} /> :
        <RecordTable key={`${config.id}:${searchParams.get('recordSearch') || ''}`} config={config} account={account}
          searchParams={searchParams} onChange={onChange} recovery={recovery} archivePath={archivePath} workspacePath={workspacePath} />}
    </section>
  );
}
