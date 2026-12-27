import { useEffect, useId, useState } from 'react';
import { ListRowsSkeleton, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { Eye, FilePlus, Pencil } from 'lucide-react';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../../backend/shared/learningRetention.js';
import { SUPPORT_CASE_REASONS, SUPPORT_CASE_VIEWS, SUPPORT_LIMITS, SUPPORT_TIME_ZONE } from '../../../backend/shared/supportWorkspace.js';
import { apiRequest } from '../../services/adminApiRequest';
import { TablePagination, TableViewport } from '../PaginatedTable';
import SupportCaseFilters from './SupportCaseFilters';
import SupportCaseRetention from './SupportCaseRetention';
import SupportRecoveryReferral, { recoveryTypes, SupportRecoveryOutcome } from './SupportRecoveryReferral';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, CARD, FIELD, KIND_LABELS, MUTED, PRIMARY, RETENTION_LABELS, STATUS_LABELS, SUPPORT_API, useSupportData } from './supportUi';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: SUPPORT_TIME_ZONE });
const activityTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium', timeZone: SUPPORT_TIME_ZONE });
const statusClasses = {
  open: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200',
  in_progress: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  resolved: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
};
const emptyFilters = { search: '', status: '', kind: '', reasonCode: '', agent: '', binState: '', dateField: 'updated', from: '', to: '', sort: 'newest', page: 1 };
const caseViewLabels = { active: 'Active cases', recycle_bin: 'Recycle Bin' };
const rowDateKeys = { updated: 'updatedAt', created: 'createdAt', resolved: 'resolvedOn', trashed: 'trashedAt' };
const pageSizes = [10, 25, 50];
const cellClass = 'px-2 py-3 align-top @lg:px-3';
const rowMetaClass = 'text-xs text-slate-600 dark:text-zinc-400';

function listDate(item, dateField) {
  const value = item[rowDateKeys[dateField]];
  if (!value) return '';
  return dateField === 'resolved' ? value.slice(0, 10) : dateTime.format(new Date(value));
}

function Status({ value }) {
  return <span className={`inline-flex w-fit rounded-full px-2 py-1 text-xs font-semibold ${statusClasses[value]}`}>{STATUS_LABELS[value]}</span>;
}

function RemovalRequest({ request }) {
  if (!request) return null;
  return <p className="text-xs text-slate-600 dark:text-zinc-400">
    Removal requested by {request.authorName || 'Support account'} #{request.authorId} · <time dateTime={request.createdAt}>{dateTime.format(new Date(request.createdAt))}</time>
  </p>;
}

function CaseForm({ record, today, busy, setBusy, onSaved, onClose, startResolving }) {
  const fieldId = useId();
  const [draft, setDraft] = useState(() => ({
    title: record?.title || '', kind: record?.kind || 'chat', status: startResolving ? 'resolved' : record?.status || 'open',
    reasonCode: record?.recovery?.resetId ? 'recovery' : record?.reasonCode || 'general',
    recoveryKind: '', recoveryReason: '',
    agentIds: record?.assignees.map(({ id }) => id) ?? [], customerName: record?.customerName || '',
    contactEmail: record?.customerEmail || '', contactPhone: record?.customerPhone || '', reference: record?.reference || '',
    description: record?.description || '', resolution: record?.resolution || '', resolvedOn: record?.resolvedOn || today,
  }));
  const [error, setError] = useState('');
  const [confirmStatus, setConfirmStatus] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  const sentToRecovery = Boolean(record?.recovery?.resetId);
  const needsReferral = draft.reasonCode === 'recovery' && !sentToRecovery;
  const awaitingRecovery = ['queued', 'restoring'].includes(record?.recovery?.status);
  const update = (event) => {
    const { name, value } = event.target;
    setDraft((previous) => ({ ...previous, [name]: value,
      ...(name === 'reasonCode' && value === 'recovery' && !sentToRecovery && previous.status === 'resolved' && { status: 'open' }),
    }));
  };

  function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (record && draft.status !== record.status) setConfirmStatus(true);
    else save();
  }

  async function save(confirmedStatus) {
    setBusy(true);
    setError('');
    const { agentIds, recoveryKind, recoveryReason, ...details } = draft;
    const assignmentChanged = record?.assignmentOptions &&
      (agentIds.length !== record.assignees.length || agentIds.some((id, index) => id !== record.assignees[index].id));
    try {
      const result = await apiRequest(`${SUPPORT_API}/cases${record ? `/${record.id}` : ''}`, {
        method: record ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...details, ...(assignmentChanged && { agentIds }),
          ...(needsReferral && { recovery: { kind: recoveryKind, reason: recoveryReason } }),
          ...(record && { version: record.version, confirmedStatus, ...(confirmedStatus && { statusReason }) }) }),
      });
      onSaved(result?.referred ? 'Case sent to Recovery for review.' : record ? 'Case updated.' : 'Case created.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const available = record?.assignmentOptions ?? [];
  const unavailable = record?.assignees.filter(({ id }) => draft.agentIds.includes(id) && !available.some((agent) => agent.id === id)) ?? [];
  const choices = [...available, ...unavailable.map((agent) => ({ ...agent, unavailable: true }))];
  function toggleAgent(id, checked) {
    setDraft((previous) => {
      const agentIds = checked ? [...previous.agentIds, id] : previous.agentIds.filter((agentId) => agentId !== id);
      return { ...previous, agentIds: agentIds.length ? agentIds : [record.createdBy] };
    });
  }
  const contactFields = [
    ['customerName', 'Customer name', SUPPORT_LIMITS.customerName, 'text'],
    ['contactEmail', 'Customer email', SUPPORT_LIMITS.email, 'email'],
    ['contactPhone', 'Customer phone', SUPPORT_LIMITS.phone, 'tel'],
    ['reference', 'Tawk conversation reference', SUPPORT_LIMITS.reference, 'text'],
  ];
  return <>
    <form onSubmit={submit} className="space-y-3">
      {sentToRecovery && <SupportRecoveryOutcome record={record} />}
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="block text-sm font-semibold">Subject
          <input name="title" className={FIELD} value={draft.title} onChange={update} maxLength={SUPPORT_LIMITS.title} required />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="text-sm font-semibold">
            <label htmlFor={`${fieldId}-kind`}>Type</label>
            <select id={`${fieldId}-kind`} name="kind" className={FIELD} value={draft.kind} onChange={update}>
              {Object.entries(KIND_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <label className="block text-sm font-semibold">Case reason
            <select name="reasonCode" className={FIELD} value={draft.reasonCode} disabled={sentToRecovery} onChange={update}>
              {Object.entries(SUPPORT_CASE_REASONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div className="text-sm font-semibold">
            <label htmlFor={`${fieldId}-status`}>Status</label>
            <select id={`${fieldId}-status`} name="status" className={FIELD} value={draft.status} onChange={update}>
              {Object.entries(STATUS_LABELS).map(([id, label]) => <option key={id} value={id}
                disabled={(needsReferral || awaitingRecovery) && id === 'resolved'}>{label}</option>)}
            </select>
          </div>
        </div>
        {needsReferral && <fieldset className="space-y-3 rounded-xl border border-theme-primary/25 bg-theme-accent-soft p-3">
          <legend className="px-1 text-sm font-bold">Recovery request</legend>
          <p className={MUTED}>Use the student’s account email and the reference for their verified Tawk conversation.</p>
          <label className="block text-sm font-semibold">Recovery type
            <select name="recoveryKind" className={FIELD} value={draft.recoveryKind} onChange={update} required>
              <option value="">Choose recovery type</option>
              {Object.entries(recoveryTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Reason for recovery
            <textarea name="recoveryReason" className={FIELD} rows={3} value={draft.recoveryReason} onChange={update}
              maxLength={LEARNING_RECOVERY_REASON_LIMIT} required />
          </label>
        </fieldset>}
        {record?.assignmentOptions && <fieldset className="space-y-1.5">
          <legend className="text-sm font-semibold">Assigned to · {draft.agentIds.length} / {SUPPORT_LIMITS.caseAssignees}</legend>
          <p className="text-xs text-slate-600 dark:text-zinc-400">Assignments default to the case creator.</p>
          {choices.length ? <div className="grid max-h-36 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2 dark:border-zinc-700">
            {choices.map(({ id, name, unavailable }) => {
              const checked = draft.agentIds.includes(id);
              return <label key={id} className="flex min-h-11 items-center gap-2 rounded px-2 text-sm hover:bg-slate-100 dark:hover:bg-zinc-800">
                <input type="checkbox" checked={checked}
                  disabled={checked ? id === record.createdBy && draft.agentIds.length === 1 : draft.agentIds.length >= SUPPORT_LIMITS.caseAssignees}
                  onChange={(event) => toggleAgent(id, event.target.checked)} />
                <span className="break-words">{name}{unavailable ? ' (unavailable)' : ''}</span>
              </label>;
            })}
          </div> : <p className={MUTED}>No active agents are available.</p>}
        </fieldset>}
        <div className="grid gap-3 sm:grid-cols-2">
          {contactFields.map(([name, label, max, type]) => <label key={name} className="block text-sm font-semibold">
            {needsReferral && name === 'contactEmail' ? 'Student account email' : label}
            <input className={FIELD} name={name} type={type} value={draft[name]} onChange={update} maxLength={max}
              required={name === 'customerName' || (needsReferral && ['contactEmail', 'reference'].includes(name))}
              readOnly={sentToRecovery && ['contactEmail', 'reference'].includes(name)} />
          </label>)}
        </div>
        <label className="block text-sm font-semibold">Case summary
          <textarea name="description" className={FIELD} value={draft.description} onChange={update} maxLength={SUPPORT_LIMITS.description} rows={3} required />
        </label>
        {draft.status === 'resolved' && <>
          <label className="block text-sm font-semibold">Resolution summary
            <textarea name="resolution" className={FIELD} value={draft.resolution} onChange={update} maxLength={SUPPORT_LIMITS.resolution} rows={3} required />
          </label>
          <label className="block text-sm font-semibold">Resolved date · Pakistan time
            <input name="resolvedOn" className={FIELD} type="date" max={today} value={draft.resolvedOn} onChange={update} required />
          </label>
        </>}
      </fieldset>
      <SupportError>{error}</SupportError>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={BUTTON} disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className={PRIMARY} disabled={busy}>{busy ? 'Saving…' : needsReferral ? 'Send to Recovery' : record ? 'Save changes' : 'Create case'}</button>
      </div>
    </form>
    {confirmStatus && <SupportDialog title="Change case status?" busy={busy} onClose={() => setConfirmStatus(false)}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (!statusReason.trim() || busy) return;
        setConfirmStatus(false);
        save(draft.status);
      }}>
        <p className={MUTED}>Change case #{record.id} from {STATUS_LABELS[record.status]} to {STATUS_LABELS[draft.status]}.</p>
        <label className="block text-sm font-semibold">Reason for status change
          <textarea className={FIELD} rows={3} required maxLength={SUPPORT_LIMITS.statusReason} value={statusReason}
            onChange={(event) => setStatusReason(event.target.value)} />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BUTTON} onClick={() => setConfirmStatus(false)}>Cancel</button>
          <button type="submit" className={PRIMARY} disabled={!statusReason.trim() || busy}>Confirm status change</button>
        </div>
      </form>
    </SupportDialog>}
  </>;
}

function CaseActivity({ record, path, refresh, busy, setBusy }) {
  const [note, setNote] = useState('');
  const [older, setOlder] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const nextBefore = older ? older.nextBefore : record.nextBefore;

  async function addNote(event) {
    event.preventDefault();
    if (busy || !note.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`${path}/notes`, { method: 'POST', body: JSON.stringify({ note }) });
      setNote('');
      setOlder(null);
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function loadOlder() {
    setLoadingOlder(true);
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest(`${path}?before=${nextBefore}`);
      setOlder({ events: [...(older?.events || []), ...result.events], nextBefore: result.nextBefore });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingOlder(false);
      setBusy(false);
    }
  }

  return (
    <section aria-label="Case activity" className="space-y-3 border-t border-slate-200 pt-4 dark:border-zinc-700">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h3 className="font-semibold">Case activity</h3>
        <span className="text-xs text-slate-600 dark:text-zinc-400">Pakistan time</span>
      </div>
      {record.retentionState === 'active' && <form onSubmit={addNote} className="space-y-2">
        <label className="block text-sm font-semibold">Internal note
          <textarea className={FIELD} rows={2} required value={note} onChange={(event) => setNote(event.target.value)} maxLength={SUPPORT_LIMITS.note} disabled={busy} />
        </label>
        <button type="submit" className={BUTTON} disabled={busy || !note.trim()}>Add note</button>
      </form>}
      <SupportError>{error}</SupportError>
      <ol className="divide-y divide-slate-200 dark:divide-zinc-700">
        {[...record.events, ...(older?.events || [])].map((entry) => (
          <li key={entry.id} className="space-y-1 py-2 text-sm">
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              {entry.authorName || 'Support account'} #{entry.authorId} · <time dateTime={entry.createdAt}>{activityTime.format(new Date(entry.createdAt))}</time>
            </p>
            <p className="whitespace-pre-wrap break-words">{entry.body}</p>
          </li>
        ))}
      </ol>
      {loadingOlder ? <ListRowsSkeleton label="Loading older case activity" count={2} />
        : nextBefore && <button type="button" className={BUTTON} disabled={busy} onClick={loadOlder}>Load older activity</button>}
    </section>
  );
}

function CaseDialog({ id, startEditing, isAdmin, today, onClose, onSaved }) {
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(startEditing);
  const [resolving, setResolving] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = `${SUPPORT_API}/cases/${id}`;
  const { data: record, error } = useSupportData(path, revision, true);
  const refresh = () => setRevision((value) => value + 1);
  const contact = record && [record.customerEmail, record.customerPhone].filter(Boolean).join(' · ');
  const active = record?.retentionState === 'active';
  const showEditor = editing && (!record || active);
  const watchRecovery = !editing && record?.status !== 'resolved' && ['queued', 'restoring', 'declined'].includes(record?.recovery?.status);
  useEffect(() => {
    if (!watchRecovery) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1);
    }, 15_000);
    return () => clearInterval(timer);
  }, [watchRecovery]);

  function editCase(resolve = false) {
    setResolving(resolve);
    setEditing(true);
  }

  return (
    <SupportDialog title={`${showEditor ? 'Edit support case' : 'Support case'} #${id}`} busy={busy} onClose={onClose}
      fixedHeight scrollKey={showEditor}>
      <SupportError>{error?.message}</SupportError>
      {!record ? !error && <ListRowsSkeleton label="Loading case" /> : showEditor ? (
        <CaseForm record={record} today={today} busy={busy} setBusy={setBusy} onSaved={onSaved} startResolving={resolving}
          onClose={startEditing ? onClose : () => { setEditing(false); setResolving(false); }} />
      ) : <>
        <div className="space-y-3 break-words">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><h3 className="text-lg font-bold">{record.title}</h3><p className={MUTED}>
              {KIND_LABELS[record.kind]} · {SUPPORT_CASE_REASONS[record.reasonCode] ?? 'General support'}
            </p></div>
            <div className="flex flex-wrap items-center gap-2">
              <Status value={record.status} />
              {active && <button type="button" className={BUTTON} disabled={busy} onClick={() => editCase()}>Edit case</button>}
            </div>
          </header>
          <p className={MUTED}>Assigned to · {record.assignees.map(({ name }) => name).join(', ')}</p>
          <div className="rounded-lg bg-slate-100 p-3 dark:bg-zinc-800">
            <p className="text-sm font-semibold">{record.customerName}</p>
            {contact && <p className={MUTED}>{contact}</p>}
            {record.reference && <p className={MUTED}>Tawk reference #{record.reference}</p>}
          </div>
          <p className="whitespace-pre-wrap text-sm">{record.description}</p>
          {record.status === 'resolved' && <div className="space-y-1 rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/40">
            <p className="text-xs font-semibold">Resolution · {record.resolvedOn}</p>
            <p className="whitespace-pre-wrap text-sm">{record.resolution}</p>
          </div>}
          {!active && <div className="space-y-1 rounded-lg bg-slate-100 p-3 dark:bg-zinc-800">
            <p className="text-xs font-semibold">{RETENTION_LABELS[record.retentionState]}</p>
            {record.trashedAt && <p className="text-xs text-slate-600 dark:text-zinc-400">
              Moved to Recycle Bin · <time dateTime={record.trashedAt}>{dateTime.format(new Date(record.trashedAt))}</time>
            </p>}
            <RemovalRequest request={record.removalRequest} />
            {record.trashReason && <>
              <p className="text-xs font-semibold">Reason for moving to the Recycle Bin</p>
              <p className="whitespace-pre-wrap text-sm">{record.trashReason}</p>
            </>}
          </div>}
          <SupportCaseRetention record={record} isAdmin={isAdmin} busy={busy} setBusy={setBusy} onSaved={onSaved} />
          {active && <SupportRecoveryReferral record={record} busy={busy} setBusy={setBusy} onSaved={onSaved} onResolve={() => editCase(true)} />}
        </div>
        <CaseActivity record={record} path={path} refresh={refresh} busy={busy} setBusy={setBusy} />
      </>}
    </SupportDialog>
  );
}

export default function SupportCasesPanel({ isAdmin, agents, today, initialAgent, revision, onRefresh }) {
  const [query, setQuery] = useState({ ...emptyFilters, view: 'active', agent: initialAgent || '' });
  const [pageSize, setPageSize] = useState(25);
  const [draftSearch, setDraftSearch] = useState('');
  const [dialog, setDialog] = useState(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const params = new URLSearchParams({ ...query, pageSize });
  const { data, pending, error } = useSupportData(`${SUPPORT_API}/cases?${params}`, revision);
  const waitingForResults = pending && !data;
  const active = query.view === 'active';
  const columnCount = 6;
  const setPage = (page) => setQuery((previous) => ({ ...previous, page }));

  function updateFilters(changes) {
    setQuery((previous) => ({ ...previous, ...changes, page: 1 }));
  }

  function search(event) {
    event.preventDefault();
    setQuery((previous) => ({ ...previous, search: draftSearch.trim(), page: 1 }));
  }

  function updateSearch(value) {
    setDraftSearch(value);
    if (!value && query.search) setQuery((previous) => ({ ...previous, search: '', page: 1 }));
  }

  function selectView(view) {
    setNotice('');
    setQuery((previous) => ({ ...previous, view, page: 1 }));
  }

  function saved(message) {
    setPage(dialog === 'new' ? 1 : data?.page ?? query.page);
    setDialog(null);
    setNotice(message);
    onRefresh();
  }

  return (
    <section aria-labelledby="support-cases-heading" className={`${CARD} space-y-4`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="support-cases-heading" className="font-bold">{isAdmin ? 'Support cases' : 'My support cases'}</h2>
        {active && <button type="button" aria-haspopup="dialog" className={PRIMARY} onClick={() => setDialog('new')}>
          <FilePlus aria-hidden="true" className="size-4" /> New case
        </button>}
      </header>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Case views">
        {SUPPORT_CASE_VIEWS.map((view) => <button key={view} type="button" className={query.view === view ? PRIMARY : BUTTON}
          aria-pressed={query.view === view} onClick={() => selectView(view)}>{caseViewLabels[view]}</button>)}
      </div>
      <SupportCaseFilters query={query} draftSearch={draftSearch} isAdmin={isAdmin} agents={agents} today={today}
        onSearch={search} onSearchInput={updateSearch} onChange={updateFilters}
        onReset={() => { setDraftSearch(''); setQuery((previous) => ({ ...emptyFilters, view: previous.view })); }} />
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800">
        <TableViewport label={`${caseViewLabels[query.view]} table`} loading={waitingForResults}>
          <table className="w-full table-fixed text-left text-sm" aria-labelledby="support-cases-heading" aria-busy={pending}>
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
              <tr>
                <th scope="col" className={cellClass}>Case</th>
                <th scope="col" className={`${cellClass} hidden w-28 @md:table-cell`}>Type</th>
                <th scope="col" className={`${cellClass} hidden w-[18%] @2xl:table-cell`}>Assigned to</th>
                <th scope="col" className={`${cellClass} w-23`}>Status</th>
                <th scope="col" className={`${cellClass} hidden w-32 @xl:table-cell`}>Date</th>
                <th scope="col" className={`${cellClass} w-14 text-right ${active ? '@sm:w-26 @lg:w-35' : ''}`}>
                  <span className="sr-only @lg:not-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {waitingForResults && <TableRowsSkeleton
                cells={['h-4 w-4/5', 'h-3 w-2/3', 'h-3 w-3/4', 'h-5 w-16 max-w-full', 'h-3 w-3/4', 'ml-auto size-7']}
                columnClassNames={['', 'hidden @md:table-cell', 'hidden @2xl:table-cell', '', 'hidden @xl:table-cell']}
                cellClass={`${cellClass} h-18 @xl:h-14`} />}
              {data?.items.map((item) => {
                const assignedTo = item.assignees?.map(({ name }) => name).join(', ') || item.agentName;
                const date = listDate(item, query.dateField);
                return (
                  <tr key={item.id} className="hover:bg-slate-50 focus-within:bg-slate-50 dark:hover:bg-zinc-800/50 dark:focus-within:bg-zinc-800/50">
                    <th scope="row" className={`${cellClass} font-normal [overflow-wrap:anywhere]`}>
                      <button type="button" aria-haspopup="dialog" disabled={pending} onClick={() => setDialog({ id: item.id, editing: false })}
                        className="min-h-6 cursor-pointer rounded text-left font-semibold text-cyan-800 hover:underline focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default dark:text-cyan-300">
                        #{item.id} {item.title}
                      </button>
                      <p className={rowMetaClass}>{item.customerName}</p>
                      {item.reasonCode && item.reasonCode !== 'general' && <p className={rowMetaClass}>{SUPPORT_CASE_REASONS[item.reasonCode]}</p>}
                      <p className={`${rowMetaClass} @md:hidden`}>{KIND_LABELS[item.kind]}</p>
                      <p className={`${rowMetaClass} @2xl:hidden`}>{assignedTo}</p>
                      {date && <p className={`${rowMetaClass} @xl:hidden`}>{date}</p>}
                      {!active && <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">{RETENTION_LABELS[item.retentionState]}</p>}
                      <RemovalRequest request={item.removalRequest} />
                    </th>
                    <td className={`${cellClass} hidden @md:table-cell`}>{KIND_LABELS[item.kind]}</td>
                    <td className={`${cellClass} hidden [overflow-wrap:anywhere] @2xl:table-cell`}>{assignedTo}</td>
                    <td className={cellClass}><Status value={item.status} /></td>
                    <td className={`${cellClass} ${rowMetaClass} hidden @xl:table-cell`}>{date || '—'}</td>
                    <td className="px-1.5 py-3 align-top">
                      <div className="flex flex-col items-end justify-end gap-1 @sm:flex-row">
                        <button type="button" aria-label={`Preview case #${item.id}`} aria-haspopup="dialog" title="Preview case" disabled={pending}
                          className={`${BUTTON} size-11 shrink-0 p-0`} onClick={() => setDialog({ id: item.id, editing: false })}>
                          <Eye aria-hidden="true" className="size-4" />
                        </button>
                        {active && <button type="button" aria-label={`Edit case #${item.id}`} aria-haspopup="dialog" title="Edit case" disabled={pending}
                          className={`${BUTTON} size-11 shrink-0 px-0 @lg:w-auto @lg:px-2`}
                          onClick={() => setDialog({ id: item.id, editing: true })}>
                          <Pencil aria-hidden="true" className="size-4" /><span className="hidden @lg:inline">Edit</span>
                        </button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!pending && (error || !data?.items.length) && <tr>
                <td colSpan={columnCount} className="px-3 py-10 text-center">
                  {error ? <div className="space-y-2">
                    <SupportError>{error.message}</SupportError>
                    <button type="button" className={BUTTON} onClick={onRefresh}>Reload cases</button>
                  </div> : <p className={MUTED}>No cases match these filters.</p>}
                </td>
              </tr>}
            </tbody>
          </table>
        </TableViewport>
        <TablePagination label="Case pages" itemName="case" data={data} page={data?.page ?? query.page}
          pageSize={pageSize} loading={pending} error={error} pageSizeOptions={pageSizes} onPageChange={setPage} onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }} />
      </div>
      {dialog === 'new' && <SupportDialog title="New support case" busy={creating} onClose={() => setDialog(null)}>
        <CaseForm today={today} busy={creating} setBusy={setCreating} onSaved={saved} onClose={() => setDialog(null)} />
      </SupportDialog>}
      {dialog && dialog !== 'new' && <CaseDialog key={dialog.id} id={dialog.id} startEditing={dialog.editing}
        isAdmin={isAdmin} today={today} onSaved={saved} onClose={() => setDialog(null)} />}
    </section>
  );
}
