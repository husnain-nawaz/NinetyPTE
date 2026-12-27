import { useEffect, useState } from 'react';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { readCommerceRecordId } from '../../backend/shared/commerceRecords.js';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../backend/shared/learningRetention.js';
import { TAWK_INBOX_URL } from '../../backend/shared/siteSupport.js';
import { apiRequest } from '../services/adminApiRequest';

function recoveryTimeLabel(minutes) {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  const remainder = minutes % 60;
  return [days && `${days}d`, hours && `${hours}h`, remainder && `${remainder}m`].filter(Boolean).join(' ');
}

export default function LearningHistoryRestore({ userId, onRestored, viewingRecovery, onViewRecovery }) {
  const [reset, setReset] = useState(null);
  const [caseNumber, setCaseNumber] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [working, setWorking] = useState(false);
  const [minutesRemaining, setMinutesRemaining] = useState(null);
  const base = `/api/learning-data/users/${userId}/reset`;
  const supportCaseId = readCommerceRecordId(caseNumber.trim());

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

  useEffect(() => {
    if (!reset?.canRestore) return;
    const expiresAt = Date.parse(reset.purgeAt);
    const updateCountdown = () => setMinutesRemaining(Math.max(0, Math.ceil((expiresAt - Date.now()) / 60_000)));
    updateCountdown();
    const countdown = setInterval(updateCountdown, 15_000);
    const deadline = setTimeout(() => {
      setReset(current => current ? { ...current, canRestore: false } : current);
      setConfirmation(false);
      if (viewingRecovery) onViewRecovery(false);
    }, Math.max(0, expiresAt - Date.now()));
    return () => { clearInterval(countdown); clearTimeout(deadline); };
  }, [reset, viewingRecovery, onViewRecovery]);

  async function restore() {
    if (!supportCaseId || !reason.trim() || !reset?.canRestore) return;
    setWorking(true);
    setIssue('');
    try {
      await apiRequest(`${base}/${reset.id}/restore`, {
        method: 'POST', body: JSON.stringify({ confirmation: 'RESTORE', supportCaseId, reason: reason.trim() }),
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
    {reset && <p className="text-sm">
      Recovery deadline <time dateTime={reset.purgeAt}>{new Date(reset.purgeAt).toLocaleString()}</time>
      {reset.canRestore && minutesRemaining > 0 && <strong className="ms-2 tabular-nums">{recoveryTimeLabel(minutesRemaining)} left</strong>}
      {reset.status === 'hiding' && <span className="ms-2">Reset in progress</span>}
      {reset.status === 'restoring' && <span className="ms-2">Restore in progress</span>}
      {reset.declinedAt ? <span className="ms-2">Recovery declined</span>
        : !reset.canRestore && ['pending', 'purging'].includes(reset.status) && <span className="ms-2">Window closed</span>}
    </p>}
    {reset?.canRestore && !reset.referralReady && <p className="text-sm">A Support agent must verify the Tawk case and send it to Recovery before the archived records can be opened.</p>}
    {reset?.canRestore && reset.referralReady && <>
      <p className="text-sm">Review the verified Tawk case before restoring. Each archived record still expires on its own retention date if that comes sooner.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onViewRecovery(!viewingRecovery)}
          className="min-h-10 rounded-lg border border-theme-primary/30 px-3 text-sm font-semibold">{viewingRecovery ? 'Return to current history' : 'View reset records'}</button>
        <button type="button" onClick={() => { setIssue(''); setCaseNumber(''); setReason(''); setConfirmation(true); }}
          className="min-h-10 rounded-lg border border-theme-primary/30 px-3 text-sm font-semibold">Restore learning history</button>
        <a href={TAWK_INBOX_URL} target="_blank" rel="noreferrer" className="px-2 py-2 text-sm underline">Open Tawk inbox</a>
      </div>
    </>}
    <ConfirmDeleteModal native primary open={confirmation} busy={working} error={issue} confirmDisabled={!supportCaseId || !reason.trim()}
      title="Restore this student’s learning history?" confirmLabel="Restore history" busyLabel="Restoring…"
      message="Only records still within their retention period can be restored. Use an ApexPanel Support case recorded or updated after the reset with the student's account email and Tawk conversation reference."
      onCancel={() => setConfirmation(false)} onConfirm={restore}>
      <label htmlFor="learning-support-case" className="block text-sm font-semibold">ApexPanel support case number</label>
      <input id="learning-support-case" value={caseNumber} onChange={event => setCaseNumber(event.target.value)} maxLength={10} inputMode="numeric"
        disabled={working} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-zinc-700" />
      <label className="mt-3 block text-sm font-semibold">Approval reason
        <textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={LEARNING_RECOVERY_REASON_LIMIT}
          rows={3} disabled={working} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm dark:border-zinc-700" />
      </label>
    </ConfirmDeleteModal>
  </section>;
}
