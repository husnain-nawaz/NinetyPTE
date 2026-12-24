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
    description: 'The case will be hidden from your workspace and sent to a Super Admin for review.',
    notice: 'Case removed from your Recycle Bin and sent for review.',
  },
  move_to_final_bin: {
    label: 'Move to Final Recycle Bin', title: 'Move case to Final Recycle Bin?', danger: true,
    description: 'A Super Admin can review the case again in the Final Recycle Bin before permanent deletion.',
    notice: 'Case moved to the Final Recycle Bin.',
  },
  return_to_bin: {
    label: 'Return to Recycle Bin', title: 'Return case to Recycle Bin?',
    description: 'The case will return to the Super Admin review section of the Recycle Bin.',
    notice: 'Case returned to the Recycle Bin for review.',
  },
  purge: {
    label: 'Permanently delete case', title: 'Permanently delete case?', danger: true,
    description: 'The case, customer details, notes, and case activity will be deleted from the database. This action is irreversible.',
    notice: 'Case permanently deleted.',
  },
};

function retentionActions(state, isAdmin) {
  if (state === 'active') return ['trash'];
  if (state === 'final_bin') return isAdmin ? ['return_to_bin', 'purge'] : [];
  if (state === 'admin_review' && !isAdmin) return [];
  return ['restore', isAdmin ? 'move_to_final_bin' : 'request_deletion'];
}

export default function SupportCaseRetention({ record, isAdmin, busy, setBusy, onSaved }) {
  const [action, setAction] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const selected = action && actions[action];

  function open(nextAction) {
    setReason('');
    setError('');
    setAction(nextAction);
  }

  async function confirm(event) {
    event.preventDefault();
    if (busy || (action === 'trash' && !reason.trim())) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`${SUPPORT_API}/cases/${record.id}/retention`, {
        method: 'POST',
        body: JSON.stringify({ action, confirmed: true, version: record.version, ...(action === 'trash' && { reason }) }),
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
        {action === 'trash' && <label className="block text-sm font-semibold">Reason for deleting
          <textarea className={FIELD} rows={3} required maxLength={SUPPORT_LIMITS.trashReason} disabled={busy}
            value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>}
        <SupportError>{error}</SupportError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BUTTON} disabled={busy} onClick={() => setAction(null)}>Cancel</button>
          <button type="submit" className={selected.danger ? DANGER : PRIMARY} disabled={busy || (action === 'trash' && !reason.trim())}>
            {busy ? 'Saving…' : selected.confirm || selected.label}
          </button>
        </div>
      </form>
    </SupportDialog>}
  </>;
}
