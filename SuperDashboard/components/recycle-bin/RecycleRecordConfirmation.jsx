import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';

const confirmation = {
  restore: { title: 'Restore this item?', label: 'Restore', busyLabel: 'Restoring…' },
  trash: { title: 'Move to Recycle Bin?', label: 'Move to Recycle Bin', busyLabel: 'Moving…' },
  purge: {
    title: 'Delete this item permanently?',
    label: 'Delete permanently',
    busyLabel: 'Deleting…',
    message: 'This action cannot be undone.',
  },
};

export default function RecycleRecordConfirmation({ label, action, message, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const restoring = action === 'restore';
  const copy = confirmation[action];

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
      title={copy.title}
      itemLabel={label}
      message={[message, copy.message].filter(Boolean).join(' ')}
      onCancel={onClose} onConfirm={confirm}
      confirmIcon={restoring ? RotateCcw : Trash2}
      confirmLabel={copy.label}
      busyLabel={copy.busyLabel}
    />
  );
}
