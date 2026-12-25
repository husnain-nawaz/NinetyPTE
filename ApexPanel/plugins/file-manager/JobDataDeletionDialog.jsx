import { useState } from 'react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { notify } from '../../../frontend/src/notifications';
import JobNotificationReason from '../../components/jobs/JobNotificationReason';
import { apiRequest } from '../../services/adminApiRequest';

export default function JobDataDeletionDialog({ file, darkMode, onClose, onDeleted, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');

  async function deleteData() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/cms/jobs/resumes/${encodeURIComponent(file.assetId)}`, { method: 'DELETE', body: JSON.stringify({ reason }) });
      notify.success('Application data moved to the File Manager Recycle Bin.');
      onDeleted();
      onClose();
    } catch (failure) {
      if (failure.status === 404) {
        onDeleted();
        onClose();
      } else {
        if (failure.status === 409) onRefresh();
        setError(failure.message || 'Could not move the application data to the Recycle Bin.');
      }
    } finally {
      setBusy(false);
    }
  }

  return <ConfirmDeleteModal native open darkMode={darkMode} title="Move this application data to the Recycle Bin?"
    message="The application, CV files, and recruitment updates can be restored from the Jobs Recycle Bin in Advanced File Manager."
    itemLabel={file.resume.name || file.name} confirmLabel="Move to Recycle Bin" busyLabel="Moving…"
    busy={busy} error={error} onCancel={onClose} onConfirm={deleteData}>
    <JobNotificationReason value={reason} onChange={setReason} disabled={busy} />
  </ConfirmDeleteModal>;
}
