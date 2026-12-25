import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { getJobCountry, isRemoteJob, JOB_FIELDS, JOB_SOCIAL_FIELDS, JOB_TYPES, normalizeJobListing } from '../../../backend/shared/jobListings.js';
import PublicJobDetails from '../../../frontend/src/jobs/PublicJobDetails';
import { countryOptions } from '../../../frontend/src/utils/countryRegions';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import JobNotificationReason from './JobNotificationReason';

const inputClass = 'w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';
const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';
const secondary = `${button} border border-slate-200 hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800`;
const primary = `${button} bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover`;

export function JobCountryField({ value, onChange, disabled }) {
  return <label className="block min-w-0 space-y-1 text-xs font-semibold">
    <span>Job country</span>
    <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} required className={inputClass}>
      <option value="">Choose a country</option>
      {countryOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>;
}

function JobField({ field, value, onChange }) {
  const { label, name, type = 'text', maxLength, required, options, rows, list } = field;
  const hintId = useId();
  const props = { name, value, onChange, className: inputClass, required, maxLength };
  return (
    <label className={`block min-w-0 space-y-1 text-xs font-semibold ${rows ? 'sm:col-span-2' : ''}`}>
      <span>{label}{!required && <span className="ml-1.5 font-normal text-slate-500 dark:text-zinc-400">(optional)</span>}</span>
      {options ? <select {...props}>{options.map((option) => <option key={option}>{option}</option>)}</select>
        : rows ? <textarea {...props} rows={rows} aria-describedby={list ? hintId : undefined} />
          : <input {...props} type={type} autoComplete="off" />}
      {list && <span id={hintId} className="block font-normal text-slate-500 dark:text-zinc-400">Enter one item per line.</span>}
    </label>
  );
}

function initialJobDraft(job) {
  const draft = Object.fromEntries([...JOB_FIELDS, ...JOB_SOCIAL_FIELDS].map(({ name }) => {
    const value = job?.[name];
    return [name, Array.isArray(value) ? value.join('\n') : value ?? (name === 'type' ? JOB_TYPES[0] : '')];
  }));
  return { ...draft, countryCode: job ? getJobCountry(job) : '' };
}

export default function JobEditorDialog({ job, onPublish, onClose }) {
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const headingRef = useRef(null);
  const request = useRef(null);
  const submitting = useRef(false);
  const titleId = useId();
  const [draft, setDraft] = useState(() => initialJobDraft(job));
  const [preview, setPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmEdit, setConfirmEdit] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function changeMode(showPreview) {
    bodyRef.current.scrollTop = 0;
    setPreview(showPreview);
  }

  useEffect(() => { headingRef.current?.focus(); }, [preview]);

  async function save(payload) {
    if (submitting.current) return;
    submitting.current = true;
    setPublishing(true);
    setError('');
    try {
      await onPublish(payload);
    } catch (failure) {
      setError(failure.message || 'Could not save this job.');
      setPublishing(false);
      submitting.current = false;
    }
  }

  function submit(event) {
    event.preventDefault();
    if (preview || submitting.current || confirmEdit) return;
    const { job: normalized, error: validationError } = normalizeJobListing(draft);
    if (validationError) { setError(validationError); return; }
    if (job) {
      setConfirmEdit(true);
      return;
    }
    const content = JSON.stringify(normalized);
    if (request.current?.content !== content) request.current = { content, id: crypto.randomUUID() };
    void save({ ...draft, id: request.current.id });
  }

  const previewJob = {
    ...draft,
    postedDaysAgo: job?.postedDaysAgo ?? 0,
    responsibilities: draft.responsibilities.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
    requirements: draft.requirements.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
  };

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!publishing) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100">
      <form onSubmit={submit} className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 sm:px-5 dark:border-zinc-700">
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-lg font-extrabold">{preview ? 'Public job preview' : job ? 'Edit Job' : 'Add Job'}</h2>
          <button type="button" onClick={onClose} disabled={publishing} aria-label="Close job editor" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-zinc-800">
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <div ref={bodyRef} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {preview ? <div className="rounded-3xl border border-cyan-200/90 bg-white p-4 shadow-sm sm:p-6">
            <PublicJobDetails job={previewJob} preview />
          </div> : <>
            <fieldset disabled={publishing} className="grid min-w-0 gap-4 sm:grid-cols-2">
              {JOB_FIELDS.map((field) => <JobField key={field.name} field={field} value={draft[field.name]}
                onChange={(event) => setDraft({ ...draft, [field.name]: event.target.value })} />)}
              {!isRemoteJob(draft) && <JobCountryField value={getJobCountry(draft)} onChange={(countryCode) => setDraft({ ...draft, countryCode })} />}
            </fieldset>
            <fieldset disabled={publishing} className="grid min-w-0 gap-4 border-t border-slate-200 pt-3 sm:grid-cols-2 dark:border-zinc-700">
              <legend className="pr-2 text-sm font-bold">Recruiter social links</legend>
              {JOB_SOCIAL_FIELDS.map((field) => <JobField key={field.name} field={field} value={draft[field.name]}
                onChange={(event) => setDraft({ ...draft, [field.name]: event.target.value })} />)}
            </fieldset>
            <p className="text-xs text-slate-600 dark:text-zinc-400">The recruiter contact will be visible on the public job board.</p>
          </>}
        </div>

        {!preview && error && <p role="alert" className="shrink-0 px-4 pb-2 text-sm font-semibold text-rose-700 sm:px-5 dark:text-rose-400">{error}</p>}
        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5 dark:border-zinc-700">
          <button type="button" onClick={onClose} disabled={publishing} className={secondary}>Cancel</button>
          {preview ? <button type="button" className={primary} onClick={() => changeMode(false)}>Back to edit</button> : <>
            <button type="button" className={secondary} disabled={publishing} onClick={() => changeMode(true)}>
              <Eye aria-hidden="true" className="size-4" /> Preview
            </button>
            <button type="submit" className={primary} disabled={publishing}>{publishing ? 'Saving…' : job ? 'Save changes' : 'Publish Job'}</button>
          </>}
        </footer>
      </form>
      {confirmEdit && <AccountConfirmationDialog title="Save changes to this job?" description={`Save the updated details for ${job.title}.`}
        confirmLabel="Confirm changes" onCancel={() => setConfirmEdit(false)} onConfirm={() => {
          setConfirmEdit(false);
          void save({ ...draft, revision: job.revision, reason: editReason });
        }}>
        <JobNotificationReason value={editReason} onChange={setEditReason} />
      </AccountConfirmationDialog>}
    </dialog>
  );
}
