import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CheckCircle2, Eye, FileUp, LoaderCircle, X } from 'lucide-react';
import { JOB_APPLICATION_EXPERIENCE, JOB_APPLICATION_SCORES, JOB_RESUME_LIMIT,
  JOB_RESUME_MAX_FILES, JOB_RESUME_TYPES } from '../../../backend/shared/jobListings.js';
import { getAuthToken } from '../utils/auth';

const field = 'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-cyan-600';
const label = 'block space-y-1 text-xs font-bold text-slate-700';
const primary = 'min-h-11 cursor-pointer rounded-full bg-cyan-700 px-5 text-sm font-bold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 disabled:opacity-50';
const iconButton = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50';
const extensions = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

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
  const titleId = useId();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const uploadPath = '/api/cms/jobs/' + encodeURIComponent(job.id) + '/resume-uploads';
  const filesRef = useRef([]);
  const [files, setFiles] = useState([]);
  const [preview, setPreview] = useState(null);

  function updateFiles(update) {
    const next = update(filesRef.current);
    filesRef.current = next;
    setFiles(next);
  }

  useEffect(() => () => {
    const remaining = filesRef.current;
    filesRef.current = [];
    for (const entry of remaining) {
      entry.controller.abort();
      URL.revokeObjectURL(entry.url);
      if (entry.uploadId) void jobRequest(uploadPath + '/' + entry.uploadId, { method: 'DELETE' }).catch(() => {});
    }
  }, [uploadPath]);

  async function uploadFile(entry, file) {
    try {
      const saved = await jobRequest(uploadPath, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file, signal: entry.controller.signal,
      });
      if (!filesRef.current.some(({ key }) => key === entry.key)) {
        void jobRequest(uploadPath + '/' + saved.id, { method: 'DELETE' }).catch(() => {});
        return null;
      }
      updateFiles((current) => current.map((item) => item.key === entry.key ? { ...item, uploadId: saved.id, uploading: false } : item));
      return saved.id;
    } catch (failure) {
      if (!entry.controller.signal.aborted) {
        updateFiles((current) => current.map((item) => item.key === entry.key ? { ...item, error: failure.message, uploading: false } : item));
      }
      return null;
    }
  }

  function addFiles(event) {
    const chosen = [...event.target.files];
    event.target.value = '';
    setError('');
    if (filesRef.current.length + chosen.length > JOB_RESUME_MAX_FILES) { setError('Choose up to two CV files.'); return; }
    for (const file of chosen) {
      const type = JOB_RESUME_TYPES.includes(file.type) ? file.type : extensions[file.name.split('.').at(-1)?.toLowerCase()];
      if (!type || !file.size || file.size > JOB_RESUME_LIMIT) {
        setError('Choose a PDF, JPEG, PNG, WebP, or GIF file up to 8 MB.');
        continue;
      }
      const entry = { key: crypto.randomUUID(), name: file.name, type, controller: new AbortController(),
        url: URL.createObjectURL(file.type === type ? file : file.slice(0, file.size, type)), uploading: true };
      const upload = uploadFile(entry, file);
      updateFiles((current) => [...current, { ...entry, upload }]);
    }
  }

  function removeFile(entry) {
    entry.controller.abort();
    if (entry.uploadId) void jobRequest(uploadPath + '/' + entry.uploadId, { method: 'DELETE' }).catch(() => {});
    if (preview?.key === entry.key) setPreview(null);
    URL.revokeObjectURL(entry.url);
    updateFiles((current) => current.filter(({ key }) => key !== entry.key));
  }

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const selectedFiles = filesRef.current;
    if (!selectedFiles.length || selectedFiles.some((entry) => entry.error)) return;
    const application = Object.fromEntries(new FormData(event.currentTarget));
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const resumeIds = await Promise.all(selectedFiles.map(({ upload }) => upload));
      if (resumeIds.some((id) => !id)) {
        setError('Remove any failed CV upload and choose the file again.');
        return;
      }
      const saved = await jobRequest('/api/cms/jobs/' + encodeURIComponent(job.id) + '/applications', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...application, resumeIds }),
      });
      if (!saved.alreadyApplied) filesRef.current = filesRef.current.map((entry) => ({ ...entry, uploadId: null }));
      setResult(saved.alreadyApplied ? 'You already applied for this job' : 'Application submitted');
    } catch (failure) {
      if (failure.status === 401) { await onSignIn(); return; }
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
        <label className={label}>Full name<input className={field} name="name" autoComplete="name" defaultValue={user.name || ''} maxLength={120} required /></label>
        <label className={label}>Account email<input className={field + ' bg-slate-50'} type="email" value={user.email || ''} readOnly /></label>
        <label className={label}>Contact phone<input className={field} name="phone" type="tel" autoComplete="tel" defaultValue={user.phone || ''} maxLength={40} required /></label>
        <label className={label}>CV files
          <input className={field + ' file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-cyan-50 file:px-3 file:py-1 file:text-cyan-900'}
            type="file" multiple accept={[...JOB_RESUME_TYPES, ...Object.keys(extensions).map((extension) => '.' + extension)].join(',')}
            onChange={addFiles} disabled={busy || files.length >= JOB_RESUME_MAX_FILES} />
          <span className="block font-normal text-slate-600">Upload one or two PDFs or images, up to 8 MB each.</span>
        </label>
        {files.length > 0 && <ul className="space-y-2" aria-label="Selected CV files">
          {files.map((entry) => <li key={entry.key} className="flex min-w-0 items-center gap-1 rounded-xl border border-slate-200 px-2 py-1 text-sm">
            <FileUp aria-hidden="true" className="mx-1 size-4 shrink-0 text-cyan-800" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold" title={entry.name}>{entry.name}</p>
              <div role="status" className={'text-xs ' + (entry.error ? 'text-rose-700' : 'text-slate-600')}>
                {entry.uploading ? <><LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
                  <span className="sr-only">Uploading CV</span></> : entry.error || 'Ready to submit'}
              </div>
            </div>
            <button className={iconButton} type="button" aria-label={'Preview ' + entry.name} onClick={() => setPreview(entry)}>
              <Eye aria-hidden="true" className="size-4" />
            </button>
            <button className={iconButton} type="button" aria-label={'Remove ' + entry.name} disabled={busy} onClick={() => removeFile(entry)}>
              <X aria-hidden="true" className="size-4" />
            </button>
          </li>)}
        </ul>}
        {preview && <section aria-label="CV preview" className="space-y-2 rounded-xl border border-slate-200 p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-sm font-bold">{preview.name}</h3>
            <button type="button" className={iconButton} aria-label="Close CV preview" onClick={() => setPreview(null)}><X aria-hidden="true" className="size-4" /></button>
          </div>
          {preview.type === 'application/pdf' ? <>
            <iframe className="h-80 w-full rounded-lg border border-slate-200" src={preview.url} title={'PDF preview for ' + preview.name} />
            <a href={preview.url} target="_blank" rel="noopener noreferrer" className="text-sm text-cyan-800 underline">Open PDF in a new tab</a>
          </> : <img src={preview.url} alt={preview.name} className="mx-auto max-h-80 max-w-full object-contain" />}
        </section>}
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
        {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
        <button type="submit" aria-busy={busy} className={`${primary} inline-flex w-full items-center justify-center gap-2`}
          disabled={busy || !files.length || files.some((entry) => entry.error)}>
          {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />} Submit application
        </button>
      </form>}
    </dialog>
  );
}
