import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CyanBarsLoader } from '../../PTEDashboard/shared/CyanBarsLoader';
import { Flag, ShieldAlert, Trash2 } from 'lucide-react';
import { isPortalRestricted } from '../../backend/shared/accountAccess.js';
import { APEX_PANEL_NAME } from '../../backend/shared/apexPanel.js';
import { fetchUserModeration, saveUserModeration } from '../services/apexPanelApi';
import AccountConfirmationDialog from './AccountConfirmationDialog';
import AdminDateTimeField from './AdminDateTimeField';
import useSuccessNotice from './useSuccessNotice';

const PORTALS = [['student', 'Student Portal'], ['dashboard', APEX_PANEL_NAME]];
const ACTION_LABELS = {
  flag: 'Flagged account', clear_flag: 'Cleared flag', set_restrictions: 'Updated access restrictions', revoke_sessions: 'Ended sign-in sessions',
  delete: 'Deleted account', restore: 'Reinstated account',
};
const ACTION_MESSAGES = {
  flag: 'Account flagged.', clear_flag: 'Account flag cleared.', set_restrictions: 'Portal access updated.',
  revoke_sessions: 'Existing sign-in sessions ended.',
  delete: 'Account moved to Deleted users.', restore: 'Account reinstated with its previous flag and access settings.',
};
const CONFIRMATIONS = {
  flag: { title: 'Flag account?', label: 'Flag account', description: 'This adds the account to Flagged users and makes it eligible for deletion.' },
  clear_flag: { title: 'Clear flag?', label: 'Clear flag', description: 'The account will leave Flagged users and must be flagged again before deletion.' },
  set_restrictions: { title: 'Update portal access?', label: 'Apply access changes', description: 'Review the portal access changes before applying them.' },
  revoke_sessions: { title: 'End all sign-in sessions?', label: 'End sessions', description: 'This signs the account out on all devices. The user can sign in again.' },
  delete: { title: 'Delete account?', label: 'Confirm deletion', description: 'This ends active sessions and blocks sign-in and registration until the account is reinstated.' },
  restore: { title: 'Reinstate account?', label: 'Reinstate account', description: 'This restores the account and its data with the flag and restrictions it had when deleted.' },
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

function PortalRestrictionSummary({ access, previousAccess }) {
  return PORTALS.map(([key, label]) => {
    const change = access?.[key];
    if (!change || JSON.stringify(previousAccess?.[key]) === JSON.stringify(change)) return null;
    const status = change.restricted
      ? (change.until ? `Restricted until ${new Date(change.until).toLocaleString()}` : 'Restricted until lifted')
      : 'Access allowed';
    return <p key={key} className="mt-0.5">{label} · {status}</p>;
  });
}

export default function UserModerationPanel({ account, onUpdated }) {
  const [record, setRecord] = useState(null);
  const [draft, setDraft] = useState(null);
  const [reason, setReason] = useState('');
  const reasonInput = useRef(null);
  const [reasonRequired, setReasonRequired] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [notice, setNotice] = useSuccessNotice();
  const [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);
  const disabled = busy || loadingHistory || error?.reload;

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

  function requestConfirmation(action, restrictions) {
    if (!record || disabled || confirmation) return;
    if (['set_restrictions', 'revoke_sessions', 'delete', 'restore'].includes(action) && !reason.trim()) {
      setReasonRequired(true);
      reasonInput.current?.focus();
      return;
    }
    setReasonRequired(false);
    setConfirmation({ action, version: record.state.version, reason: reason.trim(), restrictions });
  }

  async function confirmChange() {
    if (!confirmation || disabled) return;
    const command = confirmation;
    setConfirmation(null);
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      const { state, event } = await saveUserModeration(account.id, command);
      setRecord((previous) => ({ ...previous, state, events: [event, ...previous.events] }));
      setDraft(restrictionDraft(state));
      setReason('');
      setNotice(ACTION_MESSAGES[command.action]);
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
    if (!changed.length) return;
    const restrictions = Object.fromEntries(changed.map(([key]) => {
      const { restricted, until } = draft[key];
      return [key, { restricted, until: restricted && until ? new Date(until).toISOString() : null }];
    }));
    requestConfirmation('set_restrictions', restrictions);
  }

  const archived = Boolean(record?.state.deletedAt);
  const flagged = Boolean(record?.state.flaggedAt);
  const confirmationText = confirmation && CONFIRMATIONS[confirmation.action];

  return (
    <section aria-label="Account moderation" className="space-y-4 border-t border-slate-200 px-4 py-4 sm:px-6 dark:border-zinc-800">
      <h3 className="flex items-center gap-2 text-sm font-bold"><ShieldAlert aria-hidden="true" className="size-4" /> Account moderation</h3>
      {!record && !error && <CyanBarsLoader compact label="Loading moderation details" />}
      {error && <div className="space-y-1 text-sm text-rose-700 dark:text-rose-300"><p role="alert">{error.message}</p>{error.reload && <button type="button" onClick={reload} className="cursor-pointer font-semibold underline">Reload moderation details</button>}</div>}
      {notice && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">{notice}</p>}
      {record && (
        <>
          <label className="block space-y-1 text-xs font-semibold">
            <span>Reason for the change</span>
            <textarea ref={reasonInput} aria-invalid={reasonRequired || undefined} value={reason} onChange={(event) => {
              setReason(event.target.value);
              if (event.target.value.trim()) setReasonRequired(false);
            }} maxLength={500} rows={2} disabled={disabled} className={`${inputClass} block w-full resize-y`} />
            {reasonRequired
              ? <span role="alert" className="text-rose-700 dark:text-rose-300">Enter a reason to continue.</span>
              : <span className="font-normal text-slate-500 dark:text-zinc-400">Required for access changes, ending sessions, deletion, and reinstatement.</span>}
          </label>
          {archived ? (
            record.profileDeletion ? <Link to={`?view=recovery&type=profile&q=${account.accountNumber || account.id}`} className={buttonClass}>Open Profile Recovery</Link>
              : <button type="button" aria-haspopup="dialog" disabled={disabled} onClick={() => requestConfirmation('restore')} className={buttonClass}>Reinstate account</button>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-haspopup="dialog" disabled={disabled} onClick={() => requestConfirmation(flagged ? 'clear_flag' : 'flag')} className={buttonClass}>
                  <Flag aria-hidden="true" className="size-3.5" /> {flagged ? 'Clear flag' : 'Flag account'}
                </button>
                {flagged && <button type="button" aria-haspopup="dialog" disabled={disabled} onClick={() => requestConfirmation('delete')} className={`${buttonClass} text-rose-700 dark:text-rose-300`}>
                  <Trash2 aria-hidden="true" className="size-3.5" /> Delete account
                </button>}
                <button type="button" aria-haspopup="dialog" disabled={disabled} onClick={() => requestConfirmation('revoke_sessions')} className={buttonClass}>End all sessions</button>
              </div>
              <form onSubmit={saveAccess}>
                <fieldset disabled={disabled} className="space-y-2">
                  <legend className="mb-2 text-xs font-semibold">Portal access restrictions</legend>
                  {PORTALS.map(([key, label]) => (
                    <div key={key} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 dark:border-zinc-700">
                      <label className="flex flex-1 items-center gap-2 text-xs">
                        <input type="checkbox" checked={draft[key].restricted} className="size-4 shrink-0 accent-cyan-700" onChange={(event) => setDraft({ ...draft, [key]: { ...draft[key], restricted: event.target.checked } })} />
                        Restrict {label}
                      </label>
                      {draft[key].restricted && (
                        <AdminDateTimeField
                          label={`${label} restriction ends (optional)`}
                          value={draft[key].until}
                          onChange={(value) => setDraft((previous) => ({
                            ...previous,
                            [key]: { ...previous[key], until: value },
                          }))}
                          className="w-full sm:w-auto"
                          hideLabel
                        />
                      )}
                    </div>
                  ))}
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Leave the end time blank to keep a restriction until an administrator lifts it.</p>
                  <button type="submit" aria-haspopup="dialog" disabled={!changed.length} className={buttonClass}>Save access restrictions</button>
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
                    {event.action === 'set_restrictions' && <PortalRestrictionSummary access={event.after?.access} previousAccess={event.before?.access} />}
                  </li>
                ))}
              </ul>
            )}
            {loadingHistory ? <CyanBarsLoader compact label="Loading older moderation activity" />
              : record.beforeId && <button type="button" disabled={busy || error?.reload} onClick={loadOlder} className={buttonClass}>Older activity</button>}
          </div>
        </>
      )}
      {confirmation && (
        <AccountConfirmationDialog
          title={confirmationText.title}
          description={<><strong className="block font-semibold">{account.email}</strong><span className="mt-1 block">{confirmationText.description}</span></>}
          confirmLabel={confirmationText.label}
          danger={confirmation.action === 'delete'}
          onCancel={() => setConfirmation(null)}
          onConfirm={confirmChange}
        >
          {confirmation.restrictions && (
            <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm dark:bg-zinc-800">
              <PortalRestrictionSummary access={confirmation.restrictions} />
            </div>
          )}
          {confirmation.reason && (
            <div className="space-y-1 text-sm text-slate-600 dark:text-zinc-400">
              <p className="font-semibold">Reason</p>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{confirmation.reason}</p>
            </div>
          )}
        </AccountConfirmationDialog>
      )}
    </section>
  );
}
