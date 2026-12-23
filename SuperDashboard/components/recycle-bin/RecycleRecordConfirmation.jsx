import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';

export default function RecycleRecordConfirmation({ label, restoring, message, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (failure) {
      setError(failure.message || 'Could not update the Recycle Bin.');
      setBusy(false);
    }
  }

  return (
    <ConfirmDeleteModal
      open native primary={restoring} busy={busy} error={error}
      title={restoring ? 'Restore this item?' : 'Move to Recycle Bin?'}
      itemLabel={label} message={message} onCancel={onClose} onConfirm={confirm}
      confirmIcon={restoring ? RotateCcw : Trash2}
      confirmLabel={restoring ? 'Restore' : 'Move to Recycle Bin'}
      busyLabel={restoring ? 'Restoring…' : 'Moving…'}
    />
  );
}
