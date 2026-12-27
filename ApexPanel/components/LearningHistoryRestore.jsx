import { useEffect, useState } from 'react';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { apiRequest } from '../services/adminApiRequest';

export default function LearningHistoryRestore({ userId, onRestored }) {
  const [reset, setReset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [working, setWorking] = useState(false);
  const base = `/api/learning-data/users/${userId}/reset`;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(base, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setReset(data.reset);
    }).catch(error => {
      if (!controller.signal.aborted) setIssue(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [base]);

  async function restore() {
    setWorking(true);
    setIssue('');
    try {
      await apiRequest(`${base}/${reset.id}/restore`, { method: 'POST', body: JSON.stringify({ confirmation: 'RESTORE' }) });
      setConfirmation(false);
      setReset(null);
      onRestored();
    } catch (error) {
      setIssue(error.message);
    } finally {
      setWorking(false);
    }
  }

  if (!reset && !loading && !issue) return null;
  return <section className="space-y-2 rounded-xl border border-theme-primary/25 bg-theme-primary/5 p-4">
    <h2 className="text-sm font-bold">Learning history reset</h2>
    {loading && <p role="status" className="text-sm">Checking recovery availability…</p>}
    {!confirmation && issue && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{issue}</p>}
    {reset && <p className="text-sm">Recovery deadline {new Date(reset.purgeAt).toLocaleString()}.</p>}
    {reset?.canRestore && <button type="button" onClick={() => setConfirmation(true)}
      className="min-h-10 rounded-lg border border-theme-primary/30 px-3 text-sm font-semibold">Restore learning history</button>}
    <ConfirmDeleteModal native primary open={confirmation} busy={working} error={issue}
      title="Restore this student’s learning history?" confirmLabel="Restore history" busyLabel="Restoring…"
      message="Eligible history and community posts will be visible again. Each record keeps its original six-month expiry date."
      onCancel={() => setConfirmation(false)} onConfirm={restore} />
  </section>;
}
