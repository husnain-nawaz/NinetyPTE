import { useState } from 'react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { clearUserSession, getAuthToken, PROFILE_DELETION_NOTICE_KEY } from '../../../frontend/src/utils/auth';
import TawkSupportLink from '../contact/TawkSupportLink';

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
      if (!response.ok || !result?.success) throw new Error(result?.message || 'Unable to close your profile. Please try again.');
      try {
        sessionStorage.setItem(PROFILE_DELETION_NOTICE_KEY, result.data.purgeAt);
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
    <p className="max-w-prose text-sm text-slate-600">You can close your profile at any time, including while a subscription is active. Closing it signs you out on all devices and hides your learning history.</p>
    <p className="max-w-prose text-sm text-slate-600">Message support in Tawk within 15 days to ask for reinstatement. After that, the profile and its associated data are scheduled for permanent deletion.</p>
    <TawkSupportLink className="inline-flex min-h-10 items-center text-sm font-semibold underline" />
    <div>
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800">
        Delete my profile
      </button>
    </div>
    <ConfirmDeleteModal native open={open} title="Delete your profile?" confirmLabel="Close profile and sign out"
      message="You will lose access immediately. Profile, purchases and learning data are scheduled for permanent deletion after 15 days. During that window, contact support in Tawk to request reinstatement."
      busyLabel="Closing profile…" busy={busy} error={error} confirmDisabled={confirmation !== 'DELETE'} onConfirm={deleteProfile} onCancel={close}>
      <label htmlFor="profile-delete-confirmation" className="block text-sm font-semibold">Type DELETE to confirm</label>
      <input id="profile-delete-confirmation" autoComplete="off" value={confirmation} disabled={busy}
        onChange={event => setConfirmation(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3" />
    </ConfirmDeleteModal>
  </section>;
}
