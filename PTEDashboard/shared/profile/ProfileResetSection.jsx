import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { getAuthToken, getStoredUser, persistUserSession } from '../../../frontend/src/utils/auth';

async function learningRequest(options = {}) {
  const token = getAuthToken();
  const response = await fetch('/api/learning-data/reset', {
    credentials: 'include', cache: 'no-store', ...options,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.message || 'Unable to update learning history. Please try again.');
  return payload.data;
}

function syncLearningHistory(account, learningHistory) {
  const user = getStoredUser();
  if (!account || user?.id !== account.id || user.loginTime !== account.loginTime || user.token !== account.token) return;
  if (JSON.stringify(user.learningHistory) === JSON.stringify(learningHistory)) return;
  persistUserSession({ ...user, learningHistory }, user.token, { cookieAuthenticated: user.cookieAuthenticated });
}

export default function ProfileResetSection() {
  const [history, setHistory] = useState(null);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const reset = Boolean(history?.reset);
  const loading = !history && !error;

  useEffect(() => {
    const controller = new AbortController();
    const account = getStoredUser();
    learningRequest({ signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) {
        setHistory(result);
        syncLearningHistory(account, result);
        setError('');
      }
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!reset) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1);
    };
    const timer = setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [reset]);

  function close() {
    setOpen(false);
    setConfirmation('');
    setError('');
  }

  async function resetHistory() {
    if (confirmation !== 'RESET' || busy) return;
    setBusy(true);
    setError('');
    const account = getStoredUser();
    try {
      const result = await learningRequest({ method: 'POST', body: JSON.stringify({ confirmation }) });
      setHistory(result);
      syncLearningHistory(account, result);
      close();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--theme-dark-border)] dark:bg-[var(--theme-dark-surface)] sm:p-7">
    <h2 className="text-base font-extrabold">Reset learning history</h2>
    <p className="max-w-prose text-sm">Remove your practice and mock test attempts, answers, recordings, scores, progress and forum posts from Academic and Core. Account details, plans, purchase history and mock pack access are kept.</p>
    {reset && <p role="status" className="rounded-xl border border-emerald-600/20 bg-emerald-600/5 p-3 text-sm font-semibold">Learning history removed.</p>}
    {!open && error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error} <button type="button" className="underline" onClick={() => {
      setError('');
      setRevision(value => value + 1);
    }}>Retry</button></p>}
    <button type="button" aria-busy={loading} disabled={!history || reset} onClick={() => setOpen(true)}
      className="relative min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50">
      Reset learning history
      {loading && <LoaderCircle aria-hidden="true" className="absolute left-full top-1/2 ml-2 size-4 -translate-y-1/2 text-rose-700 motion-safe:animate-spin dark:text-rose-300" />}
    </button>
    <ConfirmDeleteModal native open={open} title="Reset learning history?"
      message="Your past practice, mock tests, scores, recordings and community posts will be removed from your account and public views when you confirm."
      confirmLabel="Reset and remove history" busyLabel="Resetting…" busy={busy} confirmDisabled={confirmation !== 'RESET'} error={error}
      onCancel={close} onConfirm={resetHistory}>
      <label htmlFor="learning-reset-confirmation" className="block text-sm font-semibold">Type RESET to confirm</label>
      <input id="learning-reset-confirmation" value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={busy}
        autoComplete="off" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-zinc-700" />
    </ConfirmDeleteModal>
  </section>;
}
