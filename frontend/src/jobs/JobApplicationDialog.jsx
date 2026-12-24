import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { JOB_APPLICATION_EXPERIENCE, JOB_APPLICATION_SCORES } from '../../../backend/shared/jobListings.js';
import { getAuthToken } from '../utils/auth';

const field = 'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-cyan-600';
const label = 'block space-y-1 text-xs font-bold text-slate-700';
const primary = 'min-h-11 cursor-pointer rounded-full bg-cyan-700 px-5 text-sm font-bold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 disabled:opacity-50';

export default function JobApplicationDialog({ job, user, onClose, onSignIn }) {
  const ref = useRef(null);
  const titleId = useId();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const application = Object.fromEntries(new FormData(event.currentTarget));
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const token = getAuthToken();
      const response = await fetch(`/api/cms/jobs/${encodeURIComponent(job.id)}/applications`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify(application),
      });
      if (response.status === 401) { await onSignIn(); return; }
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.message || 'Could not submit your application. Try again.');
      setResult(payload.data.alreadyApplied ? 'You already applied for this job' : 'Application submitted');
    } catch (failure) {
      setError(failure.message || 'Could not submit your application. Try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/60 sm:p-6">
      <header className="flex items-start justify-between gap-2">
        <h2 id={titleId} className="min-w-0 break-words pt-2 text-xl font-black">Apply for {job.title}</h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Close application" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-slate-100 disabled:opacity-50">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      {result ? <div role="status" className="mt-4 space-y-3 rounded-xl bg-emerald-50 p-4 text-emerald-900">
        <p className="flex items-center gap-2 font-bold"><CheckCircle2 aria-hidden="true" className="size-5" />{result}</p>
        <button type="button" onClick={onClose} className={primary}>Done</button>
      </div> : <form onSubmit={submit} className="mt-4 space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm [overflow-wrap:anywhere]">
          <p className="font-bold">{user.name}</p>
          <p className="text-slate-600">{user.email}</p>
          <p className="mt-1 text-xs text-slate-600">Your application is linked to this account and will be available for review in ApexPanel.</p>
        </div>
        <label className={label}>Contact phone<input className={field} name="phone" type="tel" autoComplete="tel" defaultValue={user.phone || ''} maxLength={40} required /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>PTE teaching experience<select className={field} name="experience" defaultValue="">
            <option value="">Select if applicable</option>
            {JOB_APPLICATION_EXPERIENCE.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label className={label}>PTE score band<select className={field} name="pteScore" defaultValue="">
            <option value="">Select if applicable</option>
            {JOB_APPLICATION_SCORES.map((value) => <option key={value}>{value}</option>)}
          </select></label>
        </div>
        <label className={label}>Cover note<textarea className={field} name="notes" rows={3} maxLength={3000} /></label>
        {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
        <button type="submit" className={`${primary} w-full`} disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
      </form>}
    </dialog>
  );
}
