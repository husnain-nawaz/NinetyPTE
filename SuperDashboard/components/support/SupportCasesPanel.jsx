import { useId, useState } from 'react';
import { ChevronLeft, ChevronRight, FilePlus, Search } from 'lucide-react';
import { SUPPORT_LIMITS, SUPPORT_TIME_ZONE } from '../../../backend/shared/supportWorkspace.js';
import { apiRequest } from '../../services/adminApiRequest';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, CARD, FIELD, KIND_LABELS, MUTED, PRIMARY, STATUS_LABELS, SUPPORT_API, useSupportData } from './supportUi';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: SUPPORT_TIME_ZONE });
const statusClasses = {
  open: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200',
  in_progress: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  resolved: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
};

function Status({ value }) {
  return <span className={`inline-flex w-fit rounded-full px-2 py-1 text-xs font-semibold ${statusClasses[value]}`}>{STATUS_LABELS[value]}</span>;
}

function CaseForm({ record, agents, isAdmin, today, busy, setBusy, onSaved, onClose }) {
  const fieldId = useId();
  const [draft, setDraft] = useState(() => ({
    title: record?.title || '', kind: record?.kind || 'chat', status: record?.status || 'open',
    agentId: record?.agentId == null ? '' : String(record.agentId), customerName: record?.customerName || '',
    contactEmail: record?.customerEmail || '', contactPhone: record?.customerPhone || '', reference: record?.reference || '',
    description: record?.description || '', resolution: record?.resolution || '', resolvedOn: record?.resolvedOn || today,
  }));
  const [error, setError] = useState('');
  const update = (event) => {
    const { name, value } = event.target;
    setDraft((previous) => ({ ...previous, [name]: value }));
  };

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const { agentId, ...details } = draft;
    try {
      await apiRequest(`${SUPPORT_API}/cases${record ? `/${record.id}` : ''}`, {
        method: record ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...details, ...(isAdmin && { agentId }), ...(record && { version: record.version }) }),
      });
      onSaved(record ? 'Case updated.' : 'Case created.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const choices = agents.filter((agent) => agent.available || agent.userId === record?.agentId);
  const contactFields = [
    ['customerName', 'Customer name', SUPPORT_LIMITS.customerName, 'text'],
    ['contactEmail', 'Customer email', SUPPORT_LIMITS.email, 'email'],
    ['contactPhone', 'Customer phone', SUPPORT_LIMITS.phone, 'tel'],
    ['reference', 'Tawk conversation reference', SUPPORT_LIMITS.reference, 'text'],
  ];
  return (
    <form onSubmit={save} className="space-y-3">
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="block text-sm font-semibold">Subject
          <input name="title" className={FIELD} value={draft.title} onChange={update} maxLength={SUPPORT_LIMITS.title} required />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="text-sm font-semibold">
            <label htmlFor={`${fieldId}-kind`}>Type</label>
            <select id={`${fieldId}-kind`} name="kind" className={FIELD} value={draft.kind} onChange={update}>
              {Object.entries(KIND_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div className="text-sm font-semibold">
            <label htmlFor={`${fieldId}-status`}>Status</label>
            <select id={`${fieldId}-status`} name="status" className={FIELD} value={draft.status} onChange={update}>
              {Object.entries(STATUS_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
        </div>
        {isAdmin && <div className="text-sm font-semibold">
          <label htmlFor={`${fieldId}-agent`}>Assigned agent</label>
          <select id={`${fieldId}-agent`} name="agentId" className={FIELD} value={draft.agentId} onChange={update}>
            <option value="">Unassigned</option>
            {choices.map((agent) => <option key={agent.userId} value={agent.userId}>{agent.name}{agent.available ? '' : ' (unavailable)'}</option>)}
          </select>
        </div>}
        <div className="grid gap-3 sm:grid-cols-2">
          {contactFields.map(([name, label, max, type]) => <label key={name} className="block text-sm font-semibold">{label}
            <input className={FIELD} name={name} type={type} value={draft[name]} onChange={update} maxLength={max} required={name === 'customerName'} />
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
        <button type="submit" className={PRIMARY} disabled={busy}>{busy ? 'Saving…' : record ? 'Save changes' : 'Create case'}</button>
      </div>
    </form>
  );
}

function CaseActivity({ record, path, refresh, busy, setBusy }) {
  const [note, setNote] = useState('');
  const [older, setOlder] = useState(null);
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
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest(`${path}?before=${nextBefore}`);
      setOlder({ events: [...(older?.events || []), ...result.events], nextBefore: result.nextBefore });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Case activity" className="space-y-3 border-t border-slate-200 pt-4 dark:border-zinc-700">
      <h3 className="font-semibold">Case activity</h3>
      <form onSubmit={addNote} className="space-y-2">
        <label className="block text-sm font-semibold">Internal note
          <textarea className={FIELD} rows={2} required value={note} onChange={(event) => setNote(event.target.value)} maxLength={SUPPORT_LIMITS.note} disabled={busy} />
        </label>
        <button type="submit" className={BUTTON} disabled={busy || !note.trim()}>Add note</button>
      </form>
      <SupportError>{error}</SupportError>
      <ol className="divide-y divide-slate-200 dark:divide-zinc-700">
        {[...record.events, ...(older?.events || [])].map((entry) => (
          <li key={entry.id} className="space-y-1 py-2 text-sm">
            <p className="text-xs text-slate-600 dark:text-zinc-400">{entry.authorName || 'Support account'} · {dateTime.format(new Date(entry.createdAt))}</p>
            <p className="whitespace-pre-wrap break-words">{entry.body}</p>
          </li>
        ))}
      </ol>
      {nextBefore && <button type="button" className={BUTTON} disabled={busy} onClick={loadOlder}>Load older activity</button>}
    </section>
  );
}

function CaseDialog({ id, agents, isAdmin, today, onClose, onSaved }) {
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = `${SUPPORT_API}/cases/${id}`;
  const { data: record, error } = useSupportData(path, revision);
  const refresh = () => setRevision((value) => value + 1);
  const contact = record && [record.customerEmail, record.customerPhone].filter(Boolean).join(' · ');

  return (
    <SupportDialog title={`Support case #${id}`} busy={busy} onClose={onClose}>
      {error ? <SupportError>{error.message}</SupportError> : !record ? <p role="status" className={MUTED}>Loading case…</p> : <>
        {editing ? <CaseForm record={record} agents={agents} isAdmin={isAdmin} today={today} busy={busy} setBusy={setBusy}
          onSaved={onSaved} onClose={() => setEditing(false)} /> : <div className="space-y-3 break-words">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><h3 className="text-lg font-bold">{record.title}</h3><p className={MUTED}>{KIND_LABELS[record.kind]} · {record.agentName || 'Unassigned'}</p></div>
            <Status value={record.status} />
          </header>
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
          <button type="button" className={BUTTON} disabled={busy} onClick={() => setEditing(true)}>Edit case</button>
        </div>}
        <CaseActivity record={record} path={path} refresh={refresh} busy={busy} setBusy={setBusy} />
      </>}
    </SupportDialog>
  );
}

export default function SupportCasesPanel({ isAdmin, agents, today, initialAgent, revision, onRefresh }) {
  const filterId = useId();
  const [query, setQuery] = useState({ search: '', status: '', kind: '', agent: initialAgent || '', page: 1 });
  const [draftSearch, setDraftSearch] = useState('');
  const [dialog, setDialog] = useState(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const params = new URLSearchParams(query);
  const { data, pending, error } = useSupportData(`${SUPPORT_API}/cases?${params}`, revision);

  function updateFilter(event) {
    const { name, value } = event.target;
    setQuery((previous) => ({ ...previous, [name]: value, page: 1 }));
  }

  function search(event) {
    event.preventDefault();
    setQuery((previous) => ({ ...previous, search: draftSearch.trim(), page: 1 }));
  }

  function saved(message) {
    setDialog(null);
    setNotice(message);
    onRefresh();
  }

  return (
    <section aria-labelledby="support-cases-heading" className={`${CARD} space-y-4`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="support-cases-heading" className="font-bold">{isAdmin ? 'Support cases' : 'My support cases'}</h2>
        <button type="button" className={PRIMARY} onClick={() => setDialog('new')}><FilePlus aria-hidden="true" className="size-4" /> New case</button>
      </header>
      <form onSubmit={search} className="flex flex-wrap items-end gap-2">
        <label className="min-w-44 flex-1 text-xs font-semibold">Search cases
          <input className={FIELD} type="search" maxLength={120} placeholder="Subject, customer or reference" value={draftSearch}
            onChange={(event) => { setDraftSearch(event.target.value); if (!event.target.value && query.search) setQuery({ ...query, search: '', page: 1 }); }} />
        </label>
        <button type="submit" aria-label="Search cases" className={BUTTON}><Search aria-hidden="true" className="size-4" /></button>
      </form>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-28 flex-1 text-xs font-semibold">
          <label htmlFor={`${filterId}-status`}>Status</label>
          <select id={`${filterId}-status`} className={FIELD} name="status" value={query.status} onChange={updateFilter}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        <div className="min-w-28 flex-1 text-xs font-semibold">
          <label htmlFor={`${filterId}-kind`}>Type</label>
          <select id={`${filterId}-kind`} className={FIELD} name="kind" value={query.kind} onChange={updateFilter}>
            <option value="">All types</option>
            {Object.entries(KIND_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        {isAdmin && <div className="min-w-32 flex-1 text-xs font-semibold">
          <label htmlFor={`${filterId}-agent`}>Agent</label>
          <select id={`${filterId}-agent`} className={FIELD} name="agent" value={query.agent} onChange={updateFilter}>
            <option value="">All agents</option>
            <option value="unassigned">Unassigned</option>
            {agents.map((agent) => <option key={agent.userId} value={agent.userId}>{agent.name}</option>)}
          </select>
        </div>}
      </div>
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      <SupportError>{error?.message}</SupportError>
      {!data && pending && <p role="status" className={MUTED}>Loading cases…</p>}
      {error && <button type="button" className={BUTTON} onClick={onRefresh}>Reload cases</button>}
      {data && !data.items.length && <p className={MUTED}>No cases match these filters.</p>}
      {data?.items.length > 0 && (
        <ul className="divide-y divide-slate-200 dark:divide-zinc-800">
          {data.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-1 break-words">
                <button type="button" onClick={() => setDialog(item.id)} className="cursor-pointer text-left text-sm font-semibold text-cyan-800 hover:underline dark:text-cyan-300">
                  #{item.id} {item.title}
                </button>
                <p className="text-xs text-slate-600 dark:text-zinc-400">{item.customerName} · {KIND_LABELS[item.kind]}{isAdmin && ` · ${item.agentName || 'Unassigned'}`}</p>
              </div>
              <Status value={item.status} />
              <span className="text-xs text-slate-600 dark:text-zinc-400">{dateTime.format(new Date(item.updatedAt))}</span>
            </li>
          ))}
        </ul>
      )}
      {(query.page > 1 || data?.hasMore) && <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" className={BUTTON} aria-label="Previous page" disabled={pending || query.page === 1}
          onClick={() => setQuery({ ...query, page: query.page - 1 })}><ChevronLeft aria-hidden="true" className="size-4" /></button>
        <span className={MUTED}>Page {query.page}</span>
        <button type="button" className={BUTTON} aria-label="Next page" disabled={pending || !data?.hasMore}
          onClick={() => setQuery({ ...query, page: query.page + 1 })}><ChevronRight aria-hidden="true" className="size-4" /></button>
      </div>}
      {dialog === 'new' && <SupportDialog title="New support case" busy={creating} onClose={() => setDialog(null)}>
        <CaseForm agents={agents} isAdmin={isAdmin} today={today} busy={creating} setBusy={setCreating} onSaved={saved} onClose={() => setDialog(null)} />
      </SupportDialog>}
      {typeof dialog === 'number' && <CaseDialog key={dialog} id={dialog} agents={agents} isAdmin={isAdmin} today={today} onSaved={saved} onClose={() => setDialog(null)} />}
    </section>
  );
}
