import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { Bell, Eye, RotateCcw, Trash2, X } from 'lucide-react';
import { canChangeJobRecruitmentStage, JOB_LISTING_STATUS_LABELS, JOB_RECRUITMENT_COMMENT_LIMIT, JOB_RECRUITMENT_STAGES, normalizeJobCountry } from '../../../backend/shared/jobListings.js';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { countryNames } from '../../../frontend/src/utils/countryRegions';
import { notify } from '../../../frontend/src/notifications';
import PrivateResumePreview from '../../../frontend/src/jobs/PrivateResumePreview';
import { apiRequest } from '../../services/adminApiRequest';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { formatCalendarDate, formatUtcTimestamp } from '../adminCalendarDates';
import JobHistory, { jobActorLabel } from './JobHistory';
import JobNotificationReason from './JobNotificationReason';

const field = 'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-900';
const secondary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
const primary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-theme-primary px-4 text-sm font-semibold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';

const danger = `${secondary} text-rose-700 dark:text-rose-300`;
const applicationActions = {
  trash: { title: 'Move application to the Recycle Bin?', label: 'Move to Recycle Bin', icon: Trash2,
    message: 'The application, CV, and recruitment updates can be restored from the Recycle Bin.', success: 'Application moved to the Recycle Bin.' },
  restore: { title: 'Restore this application?', label: 'Restore application', icon: RotateCcw,
    message: 'Return this application, its CV, and recruitment updates to Applied Users.', success: 'Application restored.' },
  purge: { title: 'Permanently delete this application?', label: 'Delete permanently', icon: Trash2,
    message: 'This permanently removes the application, its CV files, and recruitment updates.', success: 'Application permanently deleted.' },
};
const resumeMessages = {
  missing: 'The CV file is missing from storage. It may have been removed manually. The application details are still available.',
  unavailable: 'The CV file could not be verified in storage. The application details are still available.',
  pending: 'The CV is still being saved.',
  none: 'No CV was recorded for this application.',
};

export default function JobApplicantPreview({ applicant, onClose, onUpdated }) {
  const dialogRef = useRef(null);
  const lastSubmission = useRef(null);
  const titleId = useId();
  const stageHelpId = useId();
  const [application, setApplication] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [draftStage, setDraftStage] = useState('');
  const [comment, setComment] = useState('');
  const [showResume, setShowResume] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [dataAction, setDataAction] = useState(null);
  const [dataReason, setDataReason] = useState('');
  const [changingData, setChangingData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const recycled = Boolean(applicant.recycleId);
  const expectedSubmission = applicant.submissionId;
  const path = recycled ? `/api/cms/jobs/applicants/recycle-bin/${encodeURIComponent(applicant.recycleId)}`
    : `/api/cms/jobs/applicants/${encodeURIComponent(applicant.jobId)}/${encodeURIComponent(applicant.userId)}`;
  const resume = application?.resume;
  const file = resume?.status === 'available' ? {
    ...resume, url: recycled ? `${path}/resume` : `/api/cms/jobs/resumes/${encodeURIComponent(resume.id)}/file`,
  } : null;
  const countryCode = normalizeJobCountry(application?.countryCode);
  const stage = draftStage || application?.stage;
  const finalStage = application?.stage === 'hired' || application?.stage === 'rejected';
  const busy = saving || changingData;
  const prompt = applicationActions[dataAction];

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    apiRequest(path, { signal: request.signal }).then((data) => {
      if (request.signal.aborted) return;
      if (expectedSubmission && expectedSubmission !== data.submissionId) {
        setLoadError('This link points to an application that has changed or been removed.');
        return;
      }
      if (lastSubmission.current && lastSubmission.current !== data.submissionId) {
        setDraftStage('');
        setComment('');
        setShowResume(false);
      }
      setDraftStage((current) => canChangeJobRecruitmentStage(data.stage, current) ? current : '');
      lastSubmission.current = data.submissionId;
      setApplication(data);
      setLoadError('');
    }, (error) => {
      if (!request.signal.aborted) setLoadError(error.message || 'Could not load the application.');
    });
    return () => request.abort();
  }, [path, reload, expectedSubmission]);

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

  function confirmDataAction(action) {
    setDataReason('');
    setDataAction(action);
  }

  async function changeApplicationData() {
    setDataAction(null);
    setChangingData(true);
    setSaveError('');
    try {
      await apiRequest(path, {
        method: dataAction === 'restore' ? 'PATCH' : 'DELETE',
        body: JSON.stringify({ reason: dataReason, ...(!recycled && { revision: application.revision, submissionId: application.submissionId }) }),
      });
      onUpdated();
      onClose();
      notify.success(prompt.success);
    } catch (error) {
      setSaveError(error.message || 'Could not update the application.');
      if (error.status === 409 || error.status === 404) refreshApplication();
    } finally {
      setChangingData(false);
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); if (!busy) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100">
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-zinc-700">
          <div className="min-w-0 wrap-anywhere">
            <h2 id={titleId} className="text-lg font-extrabold">{application?.name || applicant.name || 'Application details'}</h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400">{[application?.jobTitle || applicant.jobTitle, application?.jobCompany || applicant.jobCompany].filter(Boolean).join(' · ')}</p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} aria-label="Close applicant preview" className={`${secondary} w-11 shrink-0 px-0`}><X aria-hidden="true" className="size-5" /></button>
        </header>
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {saveError && <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">{saveError}</p>}
          {loadError ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
            : !application ? <ListRowsSkeleton label="Loading applicant details" /> : <>
              <dl className="grid grid-cols-2 gap-3 wrap-anywhere text-sm sm:grid-cols-3">
                {[
                  ['Account', `${application.accountName || application.name}${application.accountNumber ? ` (${formatAccountNumber(application.accountNumber)})` : ''}`],
                  ['Email', application.email && <a key="email" href={`mailto:${application.email}`} className="text-theme-primary underline dark:text-theme-dark-accent">{application.email}</a>],
                  ['Phone', application.phone && <a key="phone" href={`tel:${application.phone}`} className="underline">{application.phone}</a>],
                  ['Country', countryCode && countryNames.of(countryCode)],
                  ['Experience', application.experience], ['PTE score', application.pteScore],
                  ['Applied (UTC)', formatCalendarDate(application.createdAt?.slice(0, 10))],
                  ['Job status', JOB_LISTING_STATUS_LABELS[application.jobStatus]],
                  ['Recruitment status', JOB_RECRUITMENT_STAGES[application.stage]],
                  ['Moved to bin (UTC)', formatCalendarDate(application.trashedAt?.slice(0, 10))],
                ].filter(([, value]) => value).map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-zinc-900">
                    <dt className="text-xs text-slate-600 dark:text-zinc-400">{label}</dt>
                    <dd className="mt-1 font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="space-y-2"><JobHistory key={application.jobId} jobId={application.jobId} /></div>
              {application.notes && <section className="space-y-1">
                <h3 className="text-sm font-bold">Applicant’s cover note</h3>
                <p className="whitespace-pre-wrap wrap-anywhere text-sm text-slate-700 dark:text-zinc-300">{application.notes}</p>
              </section>}
              {file ? <div className="space-y-3">
                <button type="button" aria-expanded={showResume} className={secondary} onClick={() => setShowResume((show) => !show)}>
                  <Eye aria-hidden="true" className="size-4" />{showResume ? 'Hide CV' : 'Preview CV'}
                </button>
                {showResume && <div className="flex h-[min(55dvh,28rem)] min-h-56"><PrivateResumePreview file={file} /></div>}
              </div> : resumeMessages[resume?.status] && <p className={`rounded-xl p-3 text-sm ${resume.status === 'missing' || resume.status === 'unavailable'
                ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/55 dark:text-amber-200' : 'bg-slate-50 text-slate-600 dark:bg-zinc-900 dark:text-zinc-400'}`}>
                {resumeMessages[resume.status]}
              </p>}
              {recycled ? <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-zinc-700">
                <button type="button" disabled={busy} className={primary} onClick={() => confirmDataAction('restore')}>
                  <RotateCcw aria-hidden="true" className="size-4" /> Restore application
                </button>
                <button type="button" disabled={busy} className={danger} onClick={() => confirmDataAction('purge')}>
                  <Trash2 aria-hidden="true" className="size-4" /> Delete permanently
                </button>
              </div> : <form className="space-y-3 border-t border-slate-200 pt-4 dark:border-zinc-700" onSubmit={(event) => {
                event.preventDefault();
                setConfirmation({ stage, comment: comment.trim(), revision: application.revision, submissionId: application.submissionId });
              }}>
                <label className="block text-xs font-semibold">Recruitment status
                  <select className={field} value={stage} aria-describedby={stageHelpId}
                    onChange={(event) => setDraftStage(event.target.value)} disabled={busy || finalStage}>
                    {Object.entries(JOB_RECRUITMENT_STAGES).filter(([value]) => canChangeJobRecruitmentStage(application.stage, value))
                      .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <p id={stageHelpId} className="text-xs text-slate-600 dark:text-zinc-400">{finalStage
                  ? 'This application is at a final stage. You can still send a message.'
                  : 'Choose any later stage to move the application forward.'}</p>
                <label className="block text-xs font-semibold">Comment to applicant (optional)
                  <textarea className={field} rows={3} value={comment} maxLength={JOB_RECRUITMENT_COMMENT_LIMIT} disabled={busy}
                    onChange={(event) => setComment(event.target.value)} placeholder="Add interview details or a message" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={busy || (stage === application.stage && !comment.trim())} className={primary}>
                    <Bell aria-hidden="true" className="size-4" />{saving ? 'Sending update…' : 'Save and notify applicant'}
                  </button>
                  <button type="button" disabled={busy} className={danger} onClick={() => confirmDataAction('trash')}>
                    <Trash2 aria-hidden="true" className="size-4" />{changingData ? 'Moving application…' : 'Delete application'}
                  </button>
                </div>
              </form>}
              {application.updates.length > 0 && <section className="space-y-2 border-t border-slate-200 pt-4 dark:border-zinc-700">
                <h3 className="text-sm font-bold">Recent updates</h3>
                <ul className="space-y-2">
                  {application.updates.map((update) => <li key={update.id} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-zinc-900">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{JOB_RECRUITMENT_STAGES[update.stage]}</span>
                      <time dateTime={update.createdAt} className="text-xs text-slate-600 dark:text-zinc-400">{formatUtcTimestamp(update.createdAt)}</time>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-400">{jobActorLabel(update.actorId, update.actorName, update.actorAccountNumber)}</p>
                    {update.comment && <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{update.comment}</p>}
                  </li>)}
                </ul>
              </section>}
            </>}
        </div>
      </div>
      {confirmation && <AccountConfirmationDialog title="Send recruitment update?"
        description={`${application.name} will see “${JOB_RECRUITMENT_STAGES[confirmation.stage]}” in their student dashboard notifications.`}
        icon={Bell} confirmLabel="Send update" onCancel={() => setConfirmation(null)} onConfirm={saveUpdate}>
        {confirmation.comment && <p className="whitespace-pre-wrap wrap-anywhere rounded-xl bg-slate-50 p-3 text-sm dark:bg-zinc-800">{confirmation.comment}</p>}
      </AccountConfirmationDialog>}
      {prompt && <AccountConfirmationDialog title={prompt.title} danger={dataAction !== 'restore'} icon={prompt.icon}
        description={prompt.message} confirmLabel={prompt.label} onCancel={() => setDataAction(null)} onConfirm={changeApplicationData}>
        <JobNotificationReason value={dataReason} onChange={setDataReason} />
      </AccountConfirmationDialog>}
    </dialog>
  );
}
