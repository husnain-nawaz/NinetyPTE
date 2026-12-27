import { useState } from 'react';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../../backend/shared/learningRetention.js';
import { apiRequest } from '../../services/adminApiRequest';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, FIELD, MUTED, PRIMARY, SUPPORT_API } from './supportUi';

export default function SupportRecoveryReferral({ record, busy, setBusy, onSaved }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const status = record.recovery?.status;
  const profile = record.recovery?.kind === 'profile';

  async function refer(event) {
    event.preventDefault();
    if (busy || !reason.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`${SUPPORT_API}/cases/${record.id}/recovery`, {
        method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
      });
      onSaved('Case sent to Recovery for review.');
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  if (status === 'queued') return <p className={MUTED}>This case is in Recovery for review.</p>;
  if (status === 'declined') return <p className={MUTED}>This recovery referral was declined.</p>;
  if (status === 'restored') return <p className={MUTED}>Recovery was completed for this case.</p>;
  if (status === 'expired') return <p className={MUTED}>The recovery window has expired.</p>;
  if (status !== 'eligible') return null;

  function close() {
    setOpen(false);
    setReason('');
    setError('');
  }

  return <>
    <button type="button" className={BUTTON} disabled={busy} onClick={() => setOpen(true)}>
      {profile ? 'Refer profile for recovery' : 'Refer for recovery'}
    </button>
    {open && <SupportDialog title={`Refer case #${record.id} for recovery?`} busy={busy} onClose={close}>
      <form className="space-y-4" onSubmit={refer}>
        <p className={MUTED}>Confirm in Tawk that the student wants to {profile ? 'reinstate their closed profile' : 'restore their learning history'}. The Recovery team will review the request for {record.customerEmail}.</p>
        <label className="block text-sm font-semibold">Reason for recovery
          <textarea className={FIELD} rows={3} value={reason} onChange={event => setReason(event.target.value)}
            required maxLength={LEARNING_RECOVERY_REASON_LIMIT} disabled={busy} />
        </label>
        <SupportError>{error}</SupportError>
        <div className="flex flex-wrap justify-end gap-2">
          <button className={BUTTON} type="button" disabled={busy} onClick={close}>Cancel</button>
          <button className={PRIMARY} type="submit" disabled={busy || !reason.trim()}>Send to Recovery</button>
        </div>
      </form>
    </SupportDialog>}
  </>;
}
