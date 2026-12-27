import { useEffect, useState } from 'react';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { TAWK_INBOX_URL } from '../../backend/shared/siteSupport.js';
import { apiRequest } from '../services/adminApiRequest';

export default function LearningHistoryRestore({ userId, onRestored, viewingRecovery, onViewRecovery }) {
  const [reset, setReset] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [tawkReference, setTawkReference] = useState('');
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [working, setWorking] = useState(false);
  const base = `/api/learning-data/users/${userId}/reset`;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(base, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) {
        setReset(data.reset);
        setTicket(data.ticket);
      }
    }).catch(error => {
      if (!controller.signal.aborted) setIssue(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [base]);

  useEffect(() => {
    if (!reset?.canRestore) return;
    const timer = setTimeout(() => {
      setReset(current => current ? { ...current, canRestore: false } : current);
      setConfirmation(false);
      if (viewingRecovery) onViewRecovery(false);
    }, Math.max(0, new Date(reset.purgeAt).getTime() - Date.now()));
    return () => clearTimeout(timer);
  }, [reset, viewingRecovery, onViewRecovery]);

  async function restore() {
    setWorking(true);
    setIssue('');
    try {
      await apiRequest(`${base}/${reset.id}/restore`, {
        method: 'POST', body: JSON.stringify({ confirmation: 'RESTORE', tawkReference: tawkReference.trim() }),
      });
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
    {reset?.canRestore && <>
      <p className="text-sm">{ticket ? `Student recovery request received as support ticket #${ticket.id}.` : 'Verify the student’s request in Tawk before restoring.'}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onViewRecovery(!viewingRecovery)}
          className="min-h-10 rounded-lg border border-theme-primary/30 px-3 text-sm font-semibold">{viewingRecovery ? 'Return to current history' : 'View reset records'}</button>
        <button type="button" onClick={() => { setIssue(''); setTawkReference(''); setConfirmation(true); }}
          className="min-h-10 rounded-lg border border-theme-primary/30 px-3 text-sm font-semibold">Restore learning history</button>
        <a href={TAWK_INBOX_URL} target="_blank" rel="noreferrer" className="px-2 py-2 text-sm underline">Open Tawk inbox</a>
      </div>
    </>}
    <ConfirmDeleteModal native primary open={confirmation} busy={working} error={issue} confirmDisabled={!ticket && !tawkReference.trim()}
      title="Restore this student’s learning history?" confirmLabel="Restore history" busyLabel="Restoring…"
      message="Confirm the student has asked for recovery. The retained records and shares become visible again, with their original dates and regular retention rules."
      onCancel={() => setConfirmation(false)} onConfirm={restore}>
      <label htmlFor="learning-tawk-reference" className="block text-sm font-semibold">
        Tawk conversation reference {ticket ? '(optional)' : '(required)'}
      </label>
      <input id="learning-tawk-reference" value={tawkReference} onChange={event => setTawkReference(event.target.value)} maxLength={120}
        disabled={working} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-zinc-700" />
    </ConfirmDeleteModal>
  </section>;
}
