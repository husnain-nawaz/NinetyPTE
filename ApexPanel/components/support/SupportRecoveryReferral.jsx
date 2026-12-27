import { useState } from 'react';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../../backend/shared/learningRetention.js';
import { apiRequest } from '../../services/adminApiRequest';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, FIELD, MUTED, PRIMARY, SUPPORT_API } from './supportUi';

export const recoveryTypes = { profile: 'Profile', learning: 'Learning History' };
const outcomes = {
  queued: 'Awaiting Recovery review',
  restoring: 'Recovery in progress',
  declined: 'Recovery declined',
  restored: 'Recovery completed',
  expired: 'Recovery window expired',
};

export function SupportRecoveryOutcome({ record, busy, onResolve }) {
  const recovery = record.recovery;
  if (!outcomes[recovery?.status]) return null;
  const waiting = recovery.status === 'queued' || recovery.status === 'restoring';
  const ready = record.status !== 'resolved' && !waiting;
  const decidedAt = recovery.decidedAt && new Date(recovery.decidedAt).toLocaleString();
  return <section aria-label="Recovery handoff" className="space-y-2 rounded-xl border border-theme-primary/25 bg-theme-accent-soft p-3 dark:border-zinc-700 dark:bg-zinc-800/60">
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h4 className="text-sm font-bold">{outcomes[recovery.status]}</h4>
      <span className={MUTED}>{recoveryTypes[recovery.kind]}</span>
    </div>
    {(recovery.reviewerName || decidedAt) && <p className={MUTED}>
      {[recovery.reviewerName, decidedAt].filter(Boolean).join(' · ')}
    </p>}
    {recovery.decisionComment && <div>
      <p className="text-xs font-semibold">Recovery reviewer’s comment</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm">{recovery.decisionComment}</p>
    </div>}
    {waiting && <p className={MUTED}>Keep this case open while Recovery reviews the request.</p>}
    {ready && <p className={MUTED}>{record.reference ? 'Follow up with the customer in Tawk, then resolve this Support case.'
      : 'Complete the Support follow-up, then resolve this case.'}</p>}
    {ready && onResolve && <button type="button" className={PRIMARY} onClick={onResolve} disabled={busy}>Resolve Support case</button>}
  </section>;
}

export default function SupportRecoveryReferral({ record, busy, setBusy, onSaved, onResolve }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const status = record.recovery?.status;
  const kinds = record.recovery?.kinds ?? [];

  async function refer(event) {
    event.preventDefault();
    if (busy || !kinds.includes(kind) || !reason.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`${SUPPORT_API}/cases/${record.id}/recovery`, {
        method: 'POST', body: JSON.stringify({ kind, reason: reason.trim() }),
      });
      onSaved('Case sent to Recovery for review.');
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  if (status !== 'eligible' || record.status === 'resolved') return <SupportRecoveryOutcome record={record} busy={busy} onResolve={onResolve} />;

  function close() {
    setOpen(false);
    setKind('');
    setReason('');
    setError('');
  }

  return <>
    <button type="button" className={BUTTON} disabled={busy} onClick={() => setOpen(true)}>
      Refer for recovery
    </button>
    {open && <SupportDialog title={`Refer case #${record.id} for recovery?`} busy={busy} onClose={close}>
      <form className="space-y-4" onSubmit={refer}>
        <p className={MUTED}>Confirm what the student wants restored in Tawk, then choose a recovery type for {record.customerEmail}.</p>
        <label className="block text-sm font-semibold">Recovery type
          <select className={FIELD} value={kind} onChange={event => setKind(event.target.value)} disabled={busy} required>
            <option value="">Choose recovery type</option>
            {Object.entries(recoveryTypes).map(([value, label]) => <option key={value} value={value} disabled={!kinds.includes(value)}>{label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">Reason for recovery
          <textarea className={FIELD} rows={3} value={reason} onChange={event => setReason(event.target.value)}
            required maxLength={LEARNING_RECOVERY_REASON_LIMIT} disabled={busy} />
        </label>
        <SupportError>{error}</SupportError>
        <div className="flex flex-wrap justify-end gap-2">
          <button className={BUTTON} type="button" disabled={busy} onClick={close}>Cancel</button>
          <button className={PRIMARY} type="submit" disabled={busy || !kinds.includes(kind) || !reason.trim()}>Send to Recovery</button>
        </div>
      </form>
    </SupportDialog>}
  </>;
}
