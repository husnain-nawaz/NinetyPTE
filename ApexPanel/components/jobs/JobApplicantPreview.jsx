import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bell, Eye, Trash2, X } from 'lucide-react';
import { JOB_RECRUITMENT_COMMENT_LIMIT, JOB_RECRUITMENT_STAGES, normalizeJobCountry } from '../../../backend/shared/jobListings.js';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { countryNames } from '../../../frontend/src/utils/countryRegions';
import { notify } from '../../../frontend/src/notifications';
import PrivateResumePreview from '../../../frontend/src/jobs/PrivateResumePreview';
import { apiRequest } from '../../services/adminApiRequest';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { formatCalendarDate } from '../adminCalendarDates';

const field = 'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-900';
const secondary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
const primary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-theme-primary px-4 text-sm font-semibold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';

export default function JobApplicantPreview({ applicant, onClose, onUpdated }) {
  const dialogRef = useRef(null);
  const lastSubmission = useRef(null);
  const titleId = useId();
  const [application, setApplication] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [draftStage, setDraftStage] = useState('');
  const [comment, setComment] = useState('');
  const [showResume, setShowResume] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const path = `/api/cms/jobs/applicants/${encodeURIComponent(applicant.jobId)}/${encodeURIComponent(applicant.userId)}`;
  const resume = application?.resume;
  const file = useMemo(() => resume?.ready ? { ...resume, url: `/api/cms/jobs/resumes/${encodeURIComponent(resume.id)}/file` } : null, [resume]);
  const countryCode = normalizeJobCountry(application?.countryCode);
  const stage = draftStage || application?.stage;
  const busy = saving || deleting;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    apiRequest(path, { signal: request.signal }).then((data) => {
      if (request.signal.aborted) return;
      if (lastSubmission.current && lastSubmission.current !== data.submissionId) {
        setDraftStage('');
        setComment('');
        setShowResume(false);
      }
      lastSubmission.current = data.submissionId;
      setApplication(data);
      setLoadError('');
    }, (error) => {
      if (!request.signal.aborted) setLoadError(error.message || 'Could not load the application.');
    });
    return () => request.abort();
  }, [path, reload]);

  async function saveUpdate() {
    const update = confirmation;
    setConfirmation(null);
    setSaving(true);
    setSaveError('');
    try {
      const saved = await apiRequest(path, { method: 'PATCH', body: JSON.stringify(update) });
      setApplication((current) => ({ ...current, stage: saved.stage, revision: saved.revision, updates: [saved.update, ...current.updates] }));
      setDraftStage('');
      setComment('');
      onUpdated();
      notify.success('Application updated and notification sent.');
    } catch (error) {
      setSaveError(error.message || 'Could not send the update.');
      if (error.status === 409 || error.status === 404) refreshApplication();
    } finally {
      setSaving(false);
    }
  }

  function refreshApplication() {
    setApplication(null);
    setReload((count) => count + 1);
    onUpdated();
  }

  async function deleteApplication() {
    setConfirmDelete(false);
    setDeleting(true);
    setSaveError('');
    try {
      await apiRequest(path, {
        method: 'DELETE', body: JSON.stringify({ revision: application.revision, submissionId: application.submissionId }),
      });
      onUpdated();
      onClose();
      notify.success('Application deleted.');
    } catch (error) {
      setSaveError(error.message || 'Could not delete the application.');
      if (error.status === 409 || error.status === 404) refreshApplication();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); if (!busy) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100">
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-zinc-700">
          <div className="min-w-0 wrap-anywhere">
            <h2 id={titleId} className="text-lg font-extrabold">{applicant.name}</h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400">{applicant.jobTitle}</p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} aria-label="Close applicant preview" className={`${secondary} w-11 shrink-0 px-0`}><X aria-hidden="true" className="size-5" /></button>
        </header>
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {saveError && <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">{saveError}</p>}
          {loadError ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
            : !application ? <ListRowsSkeleton label="Loading applicant details" /> : <>
              <dl className="grid grid-cols-2 gap-3 wrap-anywhere text-sm sm:grid-cols-3">
                {[
                  ['Account', <span>{application.accountName || application.name} (#{application.userId})</span>],
                  ['Email', <a href={`mailto:${application.email}`} className="text-theme-primary underline dark:text-theme-dark-accent">{application.email}</a>],
                  ['Phone', application.phone && <a href={`tel:${application.phone}`} className="underline">{application.phone}</a>],
                  ['Country', countryCode && countryNames.of(countryCode)],
                  ['Experience', application.experience], ['PTE score', application.pteScore],
                  ['Applied (UTC)', formatCalendarDate(application.createdAt?.slice(0, 10))],
                  ['Current status', JOB_RECRUITMENT_STAGES[application.stage]],
                ].filter(([, value]) => value).map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-zinc-900">
                    <dt className="text-xs text-slate-600 dark:text-zinc-400">{label}</dt>
                    <dd className="mt-1 font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              {application.notes && <section className="space-y-1">
                <h3 className="text-sm font-bold">Applicant’s cover note</h3>
                <p className="whitespace-pre-wrap wrap-anywhere text-sm text-slate-700 dark:text-zinc-300">{application.notes}</p>
              </section>}
              {file ? <div className="space-y-3">
                <button type="button" aria-expanded={showResume} className={secondary} onClick={() => setShowResume((show) => !show)}>
                  <Eye aria-hidden="true" className="size-4" />{showResume ? 'Hide CV' : 'Preview CV'}
                </button>
                {showResume && <div className="flex h-[min(55dvh,28rem)] min-h-56"><PrivateResumePreview file={file} /></div>}
              </div> : resume && <p className="text-sm text-slate-600 dark:text-zinc-400">The CV is still being saved.</p>}
              <form className="space-y-3 border-t border-slate-200 pt-4 dark:border-zinc-700" onSubmit={(event) => {
                event.preventDefault();
                setConfirmation({ stage, comment: comment.trim(), revision: application.revision, submissionId: application.submissionId });
              }}>
                <label className="block text-xs font-semibold">Recruitment status
                  <select className={field} value={stage} onChange={(event) => setDraftStage(event.target.value)} disabled={busy}>
                    {Object.entries(JOB_RECRUITMENT_STAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-semibold">Comment to applicant (optional)
                  <textarea className={field} rows={3} value={comment} maxLength={JOB_RECRUITMENT_COMMENT_LIMIT} disabled={busy}
                    onChange={(event) => setComment(event.target.value)} placeholder="Add interview details or a message" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={busy || (stage === application.stage && !comment.trim())} className={primary}>
                    <Bell aria-hidden="true" className="size-4" />{saving ? 'Sending update…' : 'Save and notify applicant'}
                  </button>
                  <button type="button" disabled={busy} className={`${secondary} text-rose-700 dark:text-rose-300`} onClick={() => setConfirmDelete(true)}>
                    <Trash2 aria-hidden="true" className="size-4" />{deleting ? 'Deleting application…' : 'Delete application'}
                  </button>
                </div>
              </form>
              {application.updates.length > 0 && <section className="space-y-2 border-t border-slate-200 pt-4 dark:border-zinc-700">
                <h3 className="text-sm font-bold">Recent updates</h3>
                <ul className="space-y-2">
                  {application.updates.map((update) => <li key={update.id} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-zinc-900">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{JOB_RECRUITMENT_STAGES[update.stage]}</span>
                      <time dateTime={update.createdAt} className="text-xs text-slate-600 dark:text-zinc-400">{formatCalendarDate(update.createdAt?.slice(0, 10))}</time>
                    </div>
                    {update.comment && <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{update.comment}</p>}
                  </li>)}
                </ul>
              </section>}
            </>}
        </div>
      </div>
      {confirmation && <AccountConfirmationDialog title="Send recruitment update?"
        description={`${applicant.name} will see “${JOB_RECRUITMENT_STAGES[confirmation.stage]}” in their student dashboard notifications.`}
        icon={Bell} confirmLabel="Send update" onCancel={() => setConfirmation(null)} onConfirm={saveUpdate}>
        {confirmation.comment && <p className="whitespace-pre-wrap wrap-anywhere rounded-xl bg-slate-50 p-3 text-sm dark:bg-zinc-800">{confirmation.comment}</p>}
      </AccountConfirmationDialog>}
      {confirmDelete && <AccountConfirmationDialog title="Delete this application?" danger icon={Trash2}
        description={`This permanently removes ${applicant.name}’s application, CV, and recruitment updates for this job. They can apply again while the posting is active and they meet its eligibility rules.`}
        confirmLabel="Delete application" onCancel={() => setConfirmDelete(false)} onConfirm={deleteApplication} />}
    </dialog>
  );
}
