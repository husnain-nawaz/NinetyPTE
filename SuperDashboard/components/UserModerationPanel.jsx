import { useEffect, useState } from 'react';
import { Flag, ShieldAlert, Trash2 } from 'lucide-react';
import { isPortalRestricted } from '../../backend/shared/accountAccess.js';
import { fetchUserModeration, saveUserModeration } from '../services/superAdminApi';

const PORTALS = [['student', 'Student Portal'], ['dashboard', 'Staff dashboard']];
const ACTION_LABELS = {
  flag: 'Flagged account', clear_flag: 'Cleared flag', set_restrictions: 'Updated access restrictions',
  delete: 'Deleted account', restore: 'Reinstated account',
};
const ACTION_MESSAGES = {
  flag: 'Account flagged.', clear_flag: 'Account flag cleared.', set_restrictions: 'Portal access updated.',
  delete: 'Account moved to Deleted users.', restore: 'Account reinstated with its previous flag and access settings.',
};
const buttonClass = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
const inputClass = 'rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-900';

function toLocalInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function restrictionDraft(state) {
  return Object.fromEntries(PORTALS.map(([key]) => {
    const restricted = isPortalRestricted(state, key);
    return [key, { restricted, until: restricted ? toLocalInput(state.access[key].until) : '' }];
  }));
}

function EventRestrictionChanges({ before, after }) {
  return PORTALS.map(([key, label]) => {
    const access = after?.access?.[key];
    if (!access || JSON.stringify(before?.access?.[key]) === JSON.stringify(access)) return null;
    const status = access.restricted
      ? (access.until ? `Restricted until ${new Date(access.until).toLocaleString()}` : 'Restricted until lifted')
      : 'Access allowed';
    return <p key={key} className="mt-0.5">{label} · {status}</p>;
  });
}

export default function UserModerationPanel({ account, onUpdated }) {
  const [record, setRecord] = useState(null);
  const [draft, setDraft] = useState(null);
  const [reason, setReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    fetchUserModeration(account.id, { signal: request.signal }).then((result) => {
      if (request.signal.aborted) return;
      setRecord(result);
      setDraft(restrictionDraft(result.state));
    }, (error) => {
      if (!request.signal.aborted) setError({ message: error.message, reload: true });
    });
    return () => request.abort();
  }, [account.id, revision]);

  function reload() {
    setError(null);
    setRecord(null);
    setRevision((value) => value + 1);
  }

  async function submit(action, restrictions) {
    if (busy || !record) return;
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      const { state, event } = await saveUserModeration(account.id, { action, version: record.state.version, reason, restrictions });
      setRecord((previous) => ({ ...previous, state, events: [event, ...previous.events] }));
      setDraft(restrictionDraft(state));
      setReason('');
      setConfirmDelete(false);
      setNotice(ACTION_MESSAGES[action]);
      onUpdated(state);
    } catch (error) {
      setError({ message: error.message, reload: error.status === 409 });
    } finally {
      setBusy(false);
    }
  }

  async function loadOlder() {
    setLoadingHistory(true);
    try {
      const page = await fetchUserModeration(account.id, { beforeId: record.beforeId });
      setRecord((previous) => ({ ...previous, beforeId: page.beforeId, events: [...previous.events, ...page.events] }));
    } catch (error) {
      setError({ message: error.message });
    } finally {
      setLoadingHistory(false);
    }
  }

  const initialDraft = record && restrictionDraft(record.state);
  const changed = draft && initialDraft ? PORTALS.filter(([key]) => JSON.stringify(draft[key]) !== JSON.stringify(initialDraft[key])) : [];
  function saveAccess(event) {
    event.preventDefault();
    const restrictions = Object.fromEntries(changed.map(([key]) => {
      const { restricted, until } = draft[key];
      return [key, { restricted, until: restricted && until ? new Date(until).toISOString() : null }];
    }));
    submit('set_restrictions', restrictions);
  }

  const archived = Boolean(record?.state.deletedAt);
  const flagged = Boolean(record?.state.flaggedAt);
  const disabled = busy || loadingHistory || error?.reload;

  return (
    <section aria-label="Account moderation" className="space-y-4 border-t border-slate-200 px-4 py-4 sm:px-6 dark:border-zinc-800">
      <h3 className="flex items-center gap-2 text-sm font-bold"><ShieldAlert aria-hidden="true" className="size-4" /> Account moderation</h3>
      {!record && !error && <p role="status" className="text-sm text-slate-600 dark:text-zinc-400">Loading moderation details…</p>}
      {error && <div className="space-y-1 text-sm text-rose-700 dark:text-rose-300"><p role="alert">{error.message}</p>{error.reload && <button type="button" onClick={reload} className="cursor-pointer font-semibold underline">Reload moderation details</button>}</div>}
      {notice && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">{notice}</p>}
      {record && (
        <>
          <label className="block space-y-1 text-xs font-semibold">
            <span>Reason (optional)</span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={2} disabled={disabled} className={`${inputClass} block w-full resize-y`} />
          </label>
          {archived ? (
            <div className="space-y-2">
              <p className="text-sm text-slate-600 dark:text-zinc-400">Reinstatement restores the account and its data with the flag and restrictions it had when deleted.</p>
              <button type="button" disabled={disabled} onClick={() => submit('restore')} className={buttonClass}>Reinstate account</button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={disabled} onClick={() => submit(flagged ? 'clear_flag' : 'flag')} className={buttonClass}>
                  <Flag aria-hidden="true" className="size-3.5" /> {flagged ? 'Clear flag' : 'Flag account'}
                </button>
                {flagged && <button type="button" disabled={disabled} onClick={() => setConfirmDelete(true)} className={`${buttonClass} text-rose-700 dark:text-rose-300`}>
                  <Trash2 aria-hidden="true" className="size-3.5" /> Delete account
                </button>}
              </div>
              {flagged && confirmDelete && (
                <div className="space-y-2 rounded-lg border border-rose-300 bg-rose-500/5 p-3 text-sm dark:border-rose-800">
                  <p className="[overflow-wrap:anywhere]">Delete <strong>{account.email}</strong>? Signing in and registering with this email will be blocked until the account is reinstated.</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={disabled} onClick={() => submit('delete')} className={`${buttonClass} text-rose-700 dark:text-rose-300`}>Confirm deletion</button>
                    <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className={buttonClass}>Cancel</button>
                  </div>
                </div>
              )}
              <form onSubmit={saveAccess}>
                <fieldset disabled={disabled} className="space-y-2">
                  <legend className="mb-2 text-xs font-semibold">Portal access restrictions</legend>
                  {PORTALS.map(([key, label]) => (
                    <div key={key} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 dark:border-zinc-700">
                      <label className="flex flex-1 items-center gap-2 text-xs">
                        <input type="checkbox" checked={draft[key].restricted} className="size-4 shrink-0 accent-cyan-700" onChange={(event) => setDraft({ ...draft, [key]: { ...draft[key], restricted: event.target.checked } })} />
                        Restrict {label}
                      </label>
                      {draft[key].restricted && <input type="datetime-local" aria-label={`${label} restriction ends (optional)`} title="Leave blank to keep restricted until lifted" value={draft[key].until} onChange={(event) => setDraft({ ...draft, [key]: { ...draft[key], until: event.target.value } })} className={`${inputClass} max-w-full`} />}
                    </div>
                  ))}
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Leave the end time blank to keep a restriction until a Super Admin lifts it.</p>
                  <button type="submit" disabled={!changed.length} className={buttonClass}>Save access restrictions</button>
                </fieldset>
              </form>
            </>
          )}
          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-zinc-800">
            <h4 className="text-xs font-bold">Moderation history</h4>
            {!record.events.length && <p className="text-xs text-slate-500 dark:text-zinc-400">No moderation activity yet.</p>}
            {record.events.length > 0 && (
              <ul className="divide-y divide-slate-200 text-xs dark:divide-zinc-800">
                {record.events.map((event) => (
                  <li key={event.id} className="space-y-1 py-2 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5"><strong>{ACTION_LABELS[event.action]}</strong><span className="text-slate-500 dark:text-zinc-400">{new Date(event.createdAt).toLocaleString()}</span></div>
                    <p>{event.actorName} · {event.actorEmail}</p>
                    {event.reason && <p className="text-slate-600 dark:text-zinc-400">{event.reason}</p>}
                    {event.action === 'set_restrictions' && <EventRestrictionChanges before={event.before} after={event.after} />}
                  </li>
                ))}
              </ul>
            )}
            {record.beforeId && <button type="button" disabled={loadingHistory || busy || error?.reload} onClick={loadOlder} className={buttonClass}>{loadingHistory ? 'Loading…' : 'Older activity'}</button>}
          </div>
        </>
      )}
    </section>
  );
}
