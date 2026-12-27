import { useEffect, useState } from 'react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { getAuthToken, getStoredUser, persistUserSession } from '../../../frontend/src/utils/auth';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT } from '../../../backend/shared/siteSupport';

async function learningRequest(path = '/reset', options = {}) {
  const token = getAuthToken();
  const response = await fetch(`/api/learning-data${path}`, {
    credentials: 'include', cache: 'no-store', ...options,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.message || 'Unable to update learning history. Please try again.');
  return payload.data;
}

export default function ProfileResetSection() {
  const [history, setHistory] = useState(null);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [chatUrl, setChatUrl] = useState('');
  const [requestingRecovery, setRequestingRecovery] = useState(false);
  const reset = history?.reset;

  useEffect(() => {
    const controller = new AbortController();
    learningRequest('/reset', { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) { setHistory(result); setError(''); }
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!reset?.canRestore) return;
    const controller = new AbortController();
    fetch(SITE_SUPPORT_ENDPOINT, { cache: 'no-store', signal: controller.signal }).then(response => response.json()).then(({ data }) => {
      if (!controller.signal.aborted && data?.isEnabled) setChatUrl(getTawkChatUrl(data.config?.chatUrl));
    }).catch(() => {});
    return () => controller.abort();
  }, [reset?.canRestore]);

  function close() {
    setOpen(false);
    setConfirmation('');
    setError('');
  }

  async function resetHistory() {
    if (confirmation !== 'RESET' || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await learningRequest('/reset', { method: 'POST', body: JSON.stringify({ confirmation }) });
      setHistory(result);
      const user = getStoredUser();
      if (user) {
        const { reset: savedReset, purgedThrough, retainUntil, retentionUnknown } = result;
        persistUserSession({ ...user, learningHistory: { reset: savedReset, purgedThrough, retainUntil, retentionUnknown } },
          user.token, { cookieAuthenticated: user.cookieAuthenticated });
      }
      close();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestRecovery() {
    setRequestingRecovery(true);
    setError('');
    try {
      const ticket = await learningRequest(`/reset/${reset.id}/recovery-request`, { method: 'POST' });
      setHistory(current => ({ ...current, ticket }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setRequestingRecovery(false);
    }
  }

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--theme-dark-border)] dark:bg-[var(--theme-dark-surface)] sm:p-7">
    <h2 className="text-base font-extrabold">Reset learning history</h2>
    <p className="max-w-prose text-sm">Remove your practice and mock test attempts, answers, recordings, scores, progress and forum posts from Academic and Core. Account details, plans, purchase history and mock pack access are kept.</p>
    <p className="max-w-prose text-sm">Free accounts keep each learning record for six months. A paid plan extends automatic retention through the plan and six months from the next day after it ends. Renewing extends that date for history still on file.</p>
    {reset && <div role="status" className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
      <p className="font-semibold">{reset.status === 'hiding' ? 'Reset is in progress' : reset.status === 'restoring' ? 'Support is restoring your history' : 'Learning history removed'}</p>
      <p>Support can review a recovery request before {new Date(reset.purgeAt).toLocaleString()}.</p>
      {reset.canRestore && <div className="flex flex-wrap items-center gap-2 pt-2">
        {history.ticket ? <p>Support ticket <strong>#{history.ticket.id}</strong>. Share this number with support in chat.</p> :
          <button type="button" disabled={requestingRecovery} onClick={requestRecovery} className="min-h-10 rounded-lg border border-amber-500/40 px-3 font-semibold">
            {requestingRecovery ? 'Opening ticket…' : 'Request recovery'}
          </button>}
        {chatUrl && <a href={chatUrl} target="_blank" rel="noreferrer" className="px-2 py-2 font-semibold underline">Open Tawk support chat</a>}
      </div>}
    </div>}
    {!history && !error && <p role="status" className="text-sm">Checking learning history…</p>}
    {!open && error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error} <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
    <button type="button" disabled={!history || Boolean(reset)} onClick={() => setOpen(true)}
      className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50">
      Reset learning history
    </button>
    <ConfirmDeleteModal native open={open} title="Reset learning history?"
      message="Your learning history and public shares disappear when you confirm. Support can review a recovery request within 15 days. After that window this history is permanently deleted, including if you buy or renew a plan."
      confirmLabel="Reset and remove history" busyLabel="Resetting…" busy={busy} confirmDisabled={confirmation !== 'RESET'} error={error}
      onCancel={close} onConfirm={resetHistory}>
      <label htmlFor="learning-reset-confirmation" className="block text-sm font-semibold">Type RESET to confirm</label>
      <input id="learning-reset-confirmation" value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={busy}
        autoComplete="off" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-zinc-700" />
    </ConfirmDeleteModal>
  </section>;
}
