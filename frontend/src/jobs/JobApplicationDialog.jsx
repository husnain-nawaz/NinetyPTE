import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CheckCircle2, Eye, FileUp, LoaderCircle, X } from 'lucide-react';
import { JOB_APPLICATION_EXPERIENCE, JOB_APPLICATION_SCORES, JOB_RESUME_EXTENSIONS,
  JOB_RESUME_FORMATS, JOB_RESUME_LIMIT, JOB_RESUME_MAX_MB } from '../../../backend/shared/jobListings.js';
import { useFileDrop } from '../hooks/useFileDrop';
import { getAuthToken } from '../utils/auth';

const field = 'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-cyan-600';
const label = 'block space-y-1 text-xs font-bold text-slate-700';
const primary = 'min-h-11 cursor-pointer rounded-full bg-cyan-700 px-5 text-sm font-bold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 disabled:opacity-50';
const iconButton = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50';
const acceptedFiles = [...new Set(Object.values(JOB_RESUME_EXTENSIONS)), ...Object.keys(JOB_RESUME_EXTENSIONS)].join(',');
const alreadyApplied = 'You already applied for this job';

async function jobRequest(path, options = {}) {
  const token = getAuthToken();
  const response = await fetch(path, {
    credentials: 'include', ...options,
    headers: { ...options.headers, ...(token && { Authorization: 'Bearer ' + token }) },
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw Object.assign(new Error(payload?.message || 'Could not complete the request. Try again.'), { status: response.status });
  }
  return payload.data;
}

export default function JobApplicationDialog({ job, user, onClose, onSignIn }) {
  const ref = useRef(null);
  const previewButton = useRef(null);
  const closePreviewButton = useRef(null);
  const titleId = useId();
  const fileHintId = useId();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const jobPath = '/api/cms/jobs/' + encodeURIComponent(job.id);
  const uploadPath = jobPath + '/resume-uploads';
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const { dragging, handlers } = useFileDrop(chooseFile, checking || busy || Boolean(file || result));

  function updateFile(next) {
    fileRef.current = next;
    setFile(next);
  }

  useEffect(() => {
    const controller = new AbortController();
    jobRequest(jobPath + '/application-status', { signal: controller.signal })
      .then((status) => {
        if (!controller.signal.aborted && status.alreadyApplied) setResult(alreadyApplied);
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [jobPath]);

  useEffect(() => () => {
    const selected = fileRef.current;
    fileRef.current = null;
    if (selected) releaseFile(uploadPath, selected);
  }, [uploadPath]);

  async function uploadFile(entry, originalFile, extension) {
    try {
      const saved = await jobRequest(uploadPath + '?extension=' + encodeURIComponent(extension), {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' },
        body: originalFile, signal: entry.controller.signal,
      });
      const selected = fileRef.current;
      if (selected?.controller !== entry.controller) {
        discardUpload(uploadPath, saved.id);
        return null;
      }
      updateFile({ ...selected, uploadId: saved.id, uploading: false });
      return saved.id;
    } catch (failure) {
      const selected = fileRef.current;
      if (selected?.controller === entry.controller) {
        if (failure.status === 409) setResult(alreadyApplied);
        updateFile({ ...selected, error: failure.message, uploading: false });
      }
      return null;
    }
  }

  function chooseFile(chosen) {
    if (!chosen.length || fileRef.current || submitting.current) return;
    setError('');
    if (chosen.length !== 1) {
      setError('Choose one CV file.');
      return;
    }
    const [original] = chosen;
    const extension = original.name.match(/\.[a-z0-9]+$/i)?.[0] || '';
    const type = JOB_RESUME_EXTENSIONS[extension.toLowerCase()];
    if (!type || !original.size || original.size > JOB_RESUME_LIMIT) {
      setError(`Choose a ${JOB_RESUME_FORMATS} file up to ${JOB_RESUME_MAX_MB} MB.`);
      return;
    }
    const entry = { name: original.name, type, controller: new AbortController(),
      url: URL.createObjectURL(original.type === type ? original : original.slice(0, original.size, type)), uploading: true };
    updateFile({ ...entry, upload: uploadFile(entry, original, extension) });
  }

  function removeFile() {
    releaseFile(uploadPath, fileRef.current);
    updateFile(null);
    setPreview(null);
    setError('');
  }

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    if (preview === true) closePreviewButton.current?.focus({ preventScroll: true });
    if (preview === false) previewButton.current?.focus({ preventScroll: true });
  }, [preview]);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const selected = fileRef.current;
    if (!selected || selected.error) return;
    const application = Object.fromEntries(new FormData(event.currentTarget));
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const resumeId = await selected.upload;
      if (!resumeId) {
        setError('Remove the failed CV upload and choose the file again.');
        return;
      }
      const saved = await jobRequest(jobPath + '/applications', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...application, resumeIds: [resumeId] }),
      });
      if (!saved.alreadyApplied) fileRef.current = { ...fileRef.current, uploadId: null };
      setResult(saved.alreadyApplied ? alreadyApplied : 'Application submitted');
    } catch (failure) {
      if (failure.status === 401) { await onSignIn(); return; }
      setError(failure.message || 'Could not submit your application. Try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby={titleId} {...handlers} onCancel={(event) => {
      event.preventDefault();
      if (preview) setPreview(false);
      else if (!busy) onClose();
    }} className="fixed inset-0 m-auto h-[38rem] max-h-[calc(100svh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl open:flex backdrop:bg-slate-950/60">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-6">
        <h2 id={titleId} className="line-clamp-2 min-w-0 break-words text-xl font-black">Apply for {job.title}</h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Close application" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-slate-100 disabled:opacity-50">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {result ? <div role="status" className="mx-4 mt-4 space-y-3 rounded-xl bg-emerald-50 p-4 text-emerald-900 sm:mx-6">
          <p className="flex items-center gap-2 font-bold"><CheckCircle2 aria-hidden="true" className="size-5" />{result}</p>
          <button type="button" onClick={onClose} className={primary}>Done</button>
        </div> : checking ? <div role="status" className="grid h-full place-items-center text-cyan-700">
          <LoaderCircle aria-hidden="true" className="size-6 animate-spin motion-reduce:animate-none" />
          <span className="sr-only">Checking application status</span>
        </div> : <form onSubmit={submit} inert={preview === true} className="flex h-full flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 [scrollbar-gutter:stable] sm:px-6">
            <label className={label}>Full name<input className={field} name="name" autoComplete="name" defaultValue={user.name || ''} maxLength={120} required /></label>
            <label className={label}>Account email<input className={field + ' bg-slate-50'} type="email" value={user.email || ''} readOnly /></label>
            <label className={label}>Contact phone<input className={field} name="phone" type="tel" autoComplete="tel" defaultValue={user.phone || ''} maxLength={40} required /></label>
            {!file ? <label className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-3 text-center focus-within:ring-2 focus-within:ring-cyan-600 focus-within:ring-offset-2 ${dragging ? 'border-cyan-600 bg-cyan-100' : 'border-slate-300 bg-slate-50 hover:border-cyan-500 hover:bg-cyan-50'}`}>
              <input className="sr-only" type="file" aria-label="CV file" aria-describedby={fileHintId} accept={acceptedFiles}
                onChange={(event) => {
                  const chosen = Array.from(event.currentTarget.files);
                  event.currentTarget.value = '';
                  chooseFile(chosen);
                }} />
              <FileUp aria-hidden="true" className="size-5 text-cyan-800" />
              <span className="text-sm font-semibold">Drop your CV here or <span className="text-cyan-800 underline underline-offset-2">choose a file</span></span>
              <span id={fileHintId} className="text-xs text-slate-600">One PDF or image, up to {JOB_RESUME_MAX_MB} MB.</span>
            </label> : <div className="flex min-h-28 min-w-0 items-center gap-1 rounded-xl border border-slate-200 px-2 py-1 text-sm">
              <FileUp aria-hidden="true" className="mx-1 size-4 shrink-0 text-cyan-800" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold" title={file.name}>{file.name}</p>
                <div role="status" className={'text-xs ' + (file.error ? 'text-rose-700' : 'text-slate-600')}>
                  {file.uploading ? <><LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
                    <span className="sr-only">Uploading CV</span></> : file.error || 'Ready to submit'}
                </div>
              </div>
              <button ref={previewButton} className={iconButton} type="button" aria-label={'Preview ' + file.name} onClick={() => setPreview(true)}>
                <Eye aria-hidden="true" className="size-4" />
              </button>
              <button className={iconButton} type="button" aria-label={'Remove ' + file.name} disabled={busy} onClick={removeFile}>
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>}
            <details className="rounded-xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold">Additional information (optional)</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className={label}>Experience<select className={field} name="experience" defaultValue="">
                  <option value="">Select experience</option>
                  {JOB_APPLICATION_EXPERIENCE.map((value) => <option key={value}>{value}</option>)}
                </select></label>
                <label className={label}>PTE score<select className={field} name="pteScore" defaultValue="">
                  <option value="">Select score</option>
                  {JOB_APPLICATION_SCORES.map((value) => <option key={value}>{value}</option>)}
                </select></label>
                <label className={`${label} sm:col-span-2`}>Cover note<textarea className={field} name="notes" rows={3} maxLength={3000} /></label>
              </div>
            </details>
          </div>
          <footer className="shrink-0 space-y-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
            {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
            <button type="submit" aria-busy={busy} className={`${primary} inline-flex w-full items-center justify-center gap-2`}
              disabled={busy || !file || Boolean(file.error)}>
              {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />} Submit application
            </button>
          </footer>
        </form>}
        {!result && file && preview !== null && <section aria-label="CV preview" inert={!preview}
          className={`absolute inset-0 flex flex-col gap-3 bg-white px-4 py-3 transition-[opacity,translate,visibility] duration-200 ease-out motion-reduce:translate-y-0 motion-reduce:transition-none sm:px-6 ${preview ? 'visible translate-y-0 opacity-100 starting:translate-y-2 starting:opacity-0' : 'invisible pointer-events-none translate-y-2 opacity-0'}`}>
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-bold">CV preview</h3>
              <p title={file.name} className="truncate text-xs text-slate-600">{file.name}</p>
            </div>
            <button ref={closePreviewButton} type="button" className={iconButton} aria-label="Close CV preview" onClick={() => setPreview(false)}><X aria-hidden="true" className="size-4" /></button>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {file.type === 'application/pdf'
              ? <iframe className="absolute inset-0 size-full" src={file.url} title={'PDF preview for ' + file.name} />
              : <img src={file.url} alt={file.name} className="absolute inset-0 size-full object-scale-down p-2" />}
          </div>
          {file.type === 'application/pdf' && <a href={file.url} target="_blank" rel="noopener noreferrer"
            className="shrink-0 self-start rounded py-2 text-sm font-semibold text-cyan-800 underline focus-visible:outline-2 focus-visible:outline-cyan-600">Open PDF in a new tab</a>}
        </section>}
      </div>
    </dialog>
  );
}

function discardUpload(uploadPath, uploadId) {
  void jobRequest(uploadPath + '/' + uploadId, { method: 'DELETE' }).catch(() => {});
}

function releaseFile(uploadPath, file) {
  file.controller.abort();
  URL.revokeObjectURL(file.url);
  if (file.uploadId) discardUpload(uploadPath, file.uploadId);
}
