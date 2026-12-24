import { useState } from 'react';
import { SUPPORT_LIMITS } from '../../../backend/shared/supportWorkspace.js';
import { apiRequest } from '../../services/adminApiRequest';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, DANGER, FIELD, MUTED, PRIMARY, SUPPORT_API } from './supportUi';

const actions = {
  trash: {
    label: 'Delete case', title: 'Move case to Recycle Bin?', confirm: 'Move to Recycle Bin', danger: true,
    description: 'The case will leave the active list. It can be restored from the Recycle Bin.',
    notice: 'Case moved to the Recycle Bin.',
  },
  restore: {
    label: 'Restore case', title: 'Restore case?',
    description: 'The case will return to the active list with its previous status, assignment, and notes.',
    notice: 'Case restored.',
  },
  request_deletion: {
    label: 'Remove from my Recycle Bin', title: 'Remove case from your Recycle Bin?', danger: true,
    description: 'The case will leave your Recycle Bin and appear under administrator review in ApexPanel.',
    notice: 'Case removed from your Recycle Bin and sent for review.',
  },
  mark_ready_for_deletion: {
    label: 'Mark ready for deletion', title: 'Mark case ready for permanent deletion?', danger: true,
    description: 'The case will appear under Ready for permanent deletion in the Recycle Bin.',
    notice: 'Case marked ready for permanent deletion.',
  },
  return_for_review: {
    label: 'Send back for review', title: 'Send case back for review?',
    description: 'The case will appear under Awaiting administrator review in the Recycle Bin.',
    notice: 'Case sent back for administrator review.',
  },
  purge: {
    label: 'Permanently delete case', title: 'Permanently delete case?', danger: true,
    description: 'The case, customer details, notes, and case activity will be deleted from the database. This action is irreversible.',
    notice: 'Case permanently deleted.',
  },
};

function retentionActions(state, isAdmin) {
  if (state === 'active') return ['trash'];
  if (state === 'final_bin') return isAdmin ? ['restore', 'return_for_review', 'purge'] : [];
  return ['restore', isAdmin ? 'mark_ready_for_deletion' : 'request_deletion'];
}

export default function SupportCaseRetention({ record, isAdmin, busy, setBusy, onSaved }) {
  const [action, setAction] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const selected = action && actions[action];
  const requireReason = action === 'trash';
  const showReason = requireReason || action === 'request_deletion';
  const canConfirm = !busy && (!requireReason || Boolean(reason.trim()));

  function open(nextAction) {
    setReason('');
    setError('');
    setAction(nextAction);
  }

  async function confirm(event) {
    event.preventDefault();
    if (!canConfirm) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`${SUPPORT_API}/cases/${record.id}/retention`, {
        method: 'POST',
        body: JSON.stringify({ action, confirmed: true, version: record.version, ...(showReason && { reason }) }),
      });
      onSaved(selected.notice);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {retentionActions(record.retentionState, isAdmin).map((key) => (
      <button type="button" key={key} className={`${BUTTON} ${actions[key].danger ? 'text-rose-700 dark:text-rose-300' : ''}`}
        disabled={busy} aria-haspopup="dialog" onClick={() => open(key)}>{actions[key].label}</button>
    ))}
    {selected && <SupportDialog title={selected.title} busy={busy} onClose={() => setAction(null)}>
      <form onSubmit={confirm} className="space-y-3">
        <p className="break-words text-sm font-semibold">#{record.id} {record.title}</p>
        <p className={MUTED}>{selected.description}</p>
        {showReason && <label className="block text-sm font-semibold">
          {requireReason ? 'Reason for moving to the Recycle Bin' : 'Reason for removal (optional)'}
          <textarea className={FIELD} rows={3} required={requireReason} maxLength={SUPPORT_LIMITS.trashReason} disabled={busy}
            value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>}
        <SupportError>{error}</SupportError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BUTTON} disabled={busy} onClick={() => setAction(null)}>Cancel</button>
          <button type="submit" className={selected.danger ? DANGER : PRIMARY} disabled={!canConfirm}>
            {busy ? 'Saving…' : selected.confirm || selected.label}
          </button>
        </div>
      </form>
    </SupportDialog>}
  </>;
}
