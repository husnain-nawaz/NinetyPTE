import { useState } from 'react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { notify } from '../../../frontend/src/notifications';
import { apiRequest } from '../../services/adminApiRequest';

export default function JobDataDeletionDialog({ file, darkMode, onClose, onDeleted, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function deleteData() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/cms/jobs/resumes/${encodeURIComponent(file.assetId)}`, { method: 'DELETE' });
      notify.success('Application data deleted.');
      onDeleted();
      onClose();
    } catch (failure) {
      if (failure.status === 404) {
        onDeleted();
        onClose();
      } else {
        if (failure.status === 409) onRefresh();
        setError(failure.message || 'Could not delete the application data.');
      }
    } finally {
      setBusy(false);
    }
  }

  return <ConfirmDeleteModal native open darkMode={darkMode} title="Delete this application data?"
    message="This permanently removes this applicant’s application, CV files, and recruitment updates for the deleted job."
    itemLabel={file.resume.name || file.name} confirmLabel="Delete permanently" busyLabel="Deleting…"
    busy={busy} error={error} onCancel={onClose} onConfirm={deleteData} />;
}
