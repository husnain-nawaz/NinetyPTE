import { useState } from 'react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { clearUserSession, getAuthToken, PROFILE_RESTART_NOTICE_KEY } from '../../../frontend/src/utils/auth';

export default function ProfileDeleteSection() {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function close() {
    setOpen(false);
    setConfirmation('');
    setError('');
  }

  async function deleteProfile() {
    if (busy || confirmation !== 'DELETE') return;
    setBusy(true);
    setError('');
    try {
      const token = getAuthToken();
      const response = await fetch('/api/learning-data/profile-delete', {
        method: 'POST', credentials: 'include', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify({ confirmation }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.message || 'Unable to delete your profile data. Please try again.');
      try {
        sessionStorage.setItem(PROFILE_RESTART_NOTICE_KEY, '1');
      } catch {
        // Sign-out still works if this browser blocks session storage.
      }
      clearUserSession();
      window.location.replace('/login');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
    <h2 className="text-base font-extrabold">Delete Profile</h2>
    <p className="max-w-prose text-sm text-slate-600">Clear your profile details, purchases and learning history. Use your existing email and password to sign in to a fresh profile.</p>
    <div>
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800">
        Delete my profile
      </button>
    </div>
    <ConfirmDeleteModal native open={open} title="Delete your profile?" confirmLabel="Delete profile and sign out"
      message="Your profile details, subscriptions, purchases, practice, mock tests, scores and recordings will be removed immediately. You will be signed out on every device. Your email and password will still work."
      busyLabel="Deleting profile data…" busy={busy} error={error} confirmDisabled={confirmation !== 'DELETE'} onConfirm={deleteProfile} onCancel={close}>
      <label htmlFor="profile-delete-confirmation" className="block text-sm font-semibold">Type DELETE to confirm</label>
      <input id="profile-delete-confirmation" autoComplete="off" value={confirmation} disabled={busy}
        onChange={event => setConfirmation(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3" />
    </ConfirmDeleteModal>
  </section>;
}
