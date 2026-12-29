import { useEffect, useState } from 'react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { Link } from 'react-router-dom';
import { AudioLines, Check, ChevronRight, Download, Eye, File, FileImage, Film, Link2, Link2Off, MousePointer2, Paperclip, RotateCcw, Trash2 } from 'lucide-react';
import { APEX_PANEL_PATH } from '../../../backend/shared/apexPanel.js';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import PrivateResumePreview from '../../../frontend/src/jobs/PrivateResumePreview';
import ResumePdfPreview from '../../../frontend/src/jobs/ResumePdfPreview';
import { formatCalendarDate } from '../../components/adminCalendarDates';
import FileManagerDialog from './FileManagerDialog';
import { downloadMedia, fileTrackLabel, formatMediaDate, formatMediaSize, JOB_CV_STATUSES, questionUsageStatus, RECYCLED_JOB_CV, resourcePreviewMime } from './fileManagerMedia';
import { STORAGE_PROVIDERS, STORAGE_SOURCES } from './fileManagerStorage';
import useFilePreviewSource from './useFilePreviewSource';

const MEDIA_INFO = {
  image: { label: 'Image', Icon: FileImage, look: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300' },
  question_audio: { label: 'Audio', Icon: AudioLines, look: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  video: { label: 'Video', Icon: Film, look: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300' },
  resource: { label: 'File', Icon: File, look: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300' },
};
const downloadClass = 'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold transition hover:border-teal-500 hover:text-teal-700 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:text-teal-300';
const primaryFileActionClass = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800';
const modifiedTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const countryNames = new Intl.DisplayNames(undefined, { type: 'region' });

export default function FileDetails({ file: selectedFile, onPreview, onQuestionUsage, onDelete, onRestore, recycled, selection, loadFileDetails, showQuestionUsage }) {
  const [copyStatus, setCopyStatus] = useState('');
  const [details, setDetails] = useState(undefined);
  const assetId = selectedFile?.assetId;
  const purpose = selectedFile?.purpose;
  const loadingUsage = Boolean(loadFileDetails && assetId && details === undefined);
  const file = selectedFile && details ? { ...selectedFile, ...details } : selectedFile;

  useEffect(() => {
    if (!loadFileDetails || !assetId) return;
    const request = new AbortController();
    loadFileDetails({ purpose, assetId, signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setDetails(data);
    }).catch(() => {
      if (!request.signal.aborted) setDetails(null);
    });
    return () => request.abort();
  }, [loadFileDetails, assetId, purpose]);

  const info = file && MEDIA_INFO[file.purpose];
  const scrollClass = 'min-h-0 max-h-[42%] shrink-0 overflow-auto overscroll-contain xl:max-h-none';

  if (!file) {
    return (
      <aside className={`hidden border-l border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 xl:block ${scrollClass}`}>
        <h3 className="text-sm font-bold">File details</h3>
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-950/60">
          <MousePointer2 aria-hidden="true" className="size-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
            {recycled ? 'Select a file to restore or delete it.' : selection ? 'Select a file to preview or use it.' : 'Select a file to preview or download it.'}
          </p>
        </div>
      </aside>
    );
  }

  const { Icon, label, look } = info;
  const usage = questionUsageStatus(file);
  const attachmentCount = file.questionAttachments?.length || 0;
  const tracks = new Set(file.questionAttachments?.flatMap((question) => question.tracks.map(({ id }) => id)));
  const trackLabel = fileTrackLabel(file.trackUsage);
  const { resume } = file;
  const jobStatus = JOB_CV_STATUSES[resume?.jobStatus];
  const archivedApplication = Boolean(resume?.recycleId);
  const applicationRoute = resume && new URLSearchParams({
    view: 'jobs', applicants: archivedApplication ? 'recycle-bin' : 'active',
    ...(archivedApplication ? { recycleId: resume.recycleId } : { jobId: resume.jobId, userId: resume.userId, submission: resume.submissionId }),
  });
  const deleteButton = onDelete && !resume && (
    <button type="button" aria-haspopup="dialog" disabled={loadingUsage} onClick={() => onDelete(file)}
      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 transition hover:border-rose-400 hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/60">
      <Trash2 aria-hidden="true" className="size-4" />
      {file.purging ? 'Retry permanent delete' : recycled ? 'Delete permanently' : 'Delete file'}
    </button>
  );
  const selectButton = selection && (
    <button
      type="button"
      disabled={selection.disabled}
      onClick={() => selection.onChoose(file)}
      className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-2.5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60 xl:mt-3 xl:w-full"
    >
      <Check aria-hidden="true" className="size-4" />
      {selection.label}
    </button>
  );
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(new URL(file.url, window.location.origin).href);
      setCopyStatus('Link copied');
    } catch {
      setCopyStatus('Could not copy link');
    }
  };

  return (
    <aside aria-label="File details" className={`space-y-2.5 border-b border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900 xl:border-b-0 xl:border-l ${scrollClass}`}>
      <div className="flex min-w-0 items-center gap-3 xl:block">
        <button
          type="button"
          aria-label={`Preview ${file.name}`}
          disabled={file.purging}
          onClick={() => onPreview(file)}
          className={`grid size-10 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-slate-200 transition hover:border-teal-500 disabled:cursor-default dark:border-zinc-700 xl:h-24 xl:w-full ${look}`}
        >
          {file.purpose === 'image' && !file.resume && !file.purging ? (
            <img src={file.url} alt="" className="h-full w-full object-contain p-1.5" />
          ) : <Icon aria-hidden="true" className="size-7 xl:size-10" />}
        </button>
        <div className="min-w-0 flex-1 xl:mt-4">
          <h3 title={file.name} className="truncate text-sm font-bold xl:break-all xl:whitespace-normal">{file.name}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            {label} · {formatMediaSize(file.size)}
          </p>
          {trackLabel && (
            <p className="mt-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
              {trackLabel}{file.trackUsage.relationship && ' · PTE Academic + PTE Core'}
            </p>
          )}
        </div>
        {selectButton}
      </div>
      {file.resume && <>
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950/50">
          <dl className="space-y-2">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-zinc-400">Job status</dt>
              <dd className={`text-right font-semibold ${jobStatus?.tone || ''}`}>{jobStatus?.label || 'Unavailable'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-zinc-400">Application location</dt>
              <dd className={`text-right font-semibold ${archivedApplication ? RECYCLED_JOB_CV.tone : ''}`}>
                {archivedApplication ? 'Applied Users Recycle Bin' : 'Applied Users'}
              </dd>
            </div>
            {archivedApplication && <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-zinc-400">Moved to bin</dt>
              <dd className="text-right font-semibold">{formatMediaDate(new Date(resume.trashedAt))}</dd>
            </div>}
          </dl>
          {applicationRoute && <Link to={`${APEX_PANEL_PATH}?${applicationRoute}`} className={`${downloadClass} min-h-11 w-full`}>
            <Link2 aria-hidden="true" className="size-4" /> Open in Applied Users
          </Link>}
        </div>
      </>}
      <dl className={`${recycled ? 'flex' : 'hidden xl:flex'} justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950/50`}>
        <dt className="text-slate-500 dark:text-zinc-400">{recycled ? 'Moved to bin' : 'Uploaded'}</dt>
        <dd className="text-right font-semibold">{formatMediaDate(file.date)}</dd>
      </dl>
      {file.resume && <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs [overflow-wrap:anywhere] dark:border-zinc-700 dark:bg-zinc-950/50">
        {[
          ['Job applied for', file.resume.jobTitle],
          ['Company', file.resume.jobCompany],
          ['Job published (UTC)', formatCalendarDate(file.resume.jobPublishedAt?.slice(0, 10))],
          ['Applicant name', file.resume.name],
          ['Website account', file.resume.accountName],
          ['Account email', file.resume.email],
          ['Account number', formatAccountNumber(file.resume.accountNumber)],
          ['Upload country', file.resume.countryCode ? countryNames.of(file.resume.countryCode) : 'Not detected'],
          ['File format', file.mimeType.split('/').at(-1).toUpperCase()],
        ].map(([name, value]) => <div key={name}>
          <dt className="text-slate-500 dark:text-zinc-400">{name}</dt>
          <dd className="mt-0.5 font-semibold">{value || 'Unavailable'}</dd>
        </div>)}
      </dl>}
      {file.storage && (
        <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-zinc-700 dark:bg-zinc-950/50">
          {file.accountNumber && <div>
            <dt className="text-slate-500 dark:text-zinc-400">Account number</dt>
            <dd className="mt-0.5 font-semibold">{formatAccountNumber(file.accountNumber)}</dd>
          </div>}
          <div>
            <dt className="text-slate-500 dark:text-zinc-400">Storage source</dt>
            <dd className="mt-0.5 font-semibold">{STORAGE_SOURCES[file.storage.source] || 'Unverified location'}</dd>
          </div>
          {Object.hasOwn(STORAGE_PROVIDERS, file.storage.registeredProvider ?? '') && (
            <div>
              <dt className="text-slate-500 dark:text-zinc-400">Registered provider</dt>
              <dd className="mt-0.5 font-semibold">{STORAGE_PROVIDERS[file.storage.registeredProvider]}</dd>
            </div>
          )}
          {file.storage.relativePath && (
            <div>
              <dt className="text-slate-500 dark:text-zinc-400">{file.storage.status === 'available' ? 'Relative storage path' : 'Registered path'}</dt>
              <dd className="mt-0.5 break-all font-mono">{file.storage.relativePath}</dd>
            </div>
          )}
          {(!resume || file.storage.status !== 'available') && <div>
            <dt className="text-slate-500 dark:text-zinc-400">{resume ? 'CV storage' : 'Availability'}</dt>
            <dd className={`mt-0.5 font-semibold ${file.storage.status === 'available' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
              {{ available: 'Available', missing: 'File missing from storage', unavailable: 'File unavailable' }[file.storage.status] || 'Unverified'}
            </dd>
          </div>}
          {file.storage.modifiedAt && (
            <div>
              <dt className="text-slate-500 dark:text-zinc-400">Last modified</dt>
              <dd className="mt-0.5 font-semibold">{modifiedTimeFormat.format(new Date(file.storage.modifiedAt))} · {formatMediaSize(file.storage.byteSize)}</dd>
            </div>
          )}
        </dl>
      )}
      {!file.purging && <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onPreview(file)} className={`${selection || recycled ? downloadClass : primaryFileActionClass} xl:w-full`}>
          <Eye aria-hidden="true" className="size-4" />
          Preview file
        </button>
        <button type="button" onClick={() => downloadMedia(file)} className={`${downloadClass} xl:flex-1`}>
          <Download aria-hidden="true" className="size-4" />
          Download
        </button>
        {!file.resume && <button type="button" onClick={copyLink} className={`${downloadClass} xl:flex-1`}>
          <Link2 aria-hidden="true" className="size-4" />
          Copy link
        </button>}
      </div>}
      {copyStatus && <p role="status" className="text-xs text-slate-600 dark:text-zinc-300">{copyStatus}</p>}
      {showQuestionUsage && (loadingUsage ? (
        <LoadingSkeleton label="Loading question usage" className="rounded-xl border border-slate-200 px-3 py-2.5 dark:border-zinc-800">
          <Shimmer className="h-4 w-28" />
        </LoadingSkeleton>
      ) : usage === 'unknown' ? (
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">Question usage unavailable</p>
      ) : (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => onQuestionUsage(file)}
          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
            usage === 'attached'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-500 dark:border-emerald-800 dark:bg-emerald-950/55 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-500 dark:border-amber-800 dark:bg-amber-950/45 dark:text-amber-200'
          }`}
        >
          {usage === 'attached' ? <Paperclip aria-hidden="true" className="size-4 shrink-0" /> : <Link2Off aria-hidden="true" className="size-4 shrink-0" />}
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold">{usage === 'attached' ? 'Attached' : 'Not attached'}</span>
            <span className="block text-[11px]">
              {attachmentCount} {attachmentCount === 1 ? 'question' : 'questions'}
              {tracks.size === 2 ? ' · Academic + Core' : tracks.size === 1 ? ` · ${tracks.has('academic') ? 'Academic' : 'Core'}` : ''}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
        </button>
      ))}
      {onRestore && !resume && !file.purging && (
        <button type="button" aria-haspopup="dialog" onClick={() => onRestore(file)} className={`${primaryFileActionClass} w-full`}>
          <RotateCcw aria-hidden="true" className="size-4" /> Restore file
        </button>
      )}
      {file.purging && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">Permanent deletion started</p>}
      {deleteButton}
    </aside>
  );
}

function ResourceFilePreview({ file, mime }) {
  const source = useFilePreviewSource(file, mime);
  const [failed, setFailed] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const showError = () => setFailed(true);

  if (!source) return <LoadingSkeleton label="Loading file preview"><Shimmer className="h-8 w-full" /></LoadingSkeleton>;
  if (source.error || failed) return <p className="text-sm text-slate-600 dark:text-zinc-400">Preview unavailable. Download the file to open it.</p>;
  if (mime === 'application/pdf') return <div className="flex min-h-0 flex-1 flex-col"><ResumePdfPreview url={source.url} /></div>;
  if (mime.startsWith('image/')) return <img src={source.url} alt={file.name} onError={showError} className="mx-auto max-h-[63dvh] max-w-full object-contain" />;
  if (audioOnly || mime.startsWith('audio/')) return <audio src={source.url} aria-label={file.name} controls preload="metadata" onError={showError} className="w-full" />;
  return <video src={source.url} aria-label={file.name} controls playsInline preload="metadata" onError={showError}
    onLoadedMetadata={(event) => { if (!event.currentTarget.videoWidth) setAudioOnly(true); }}
    className="mx-auto max-h-[63dvh] w-full rounded-xl bg-black" />;
}

export function FilePreview({ file, onClose }) {
  const { Icon, label, look } = MEDIA_INFO[file.purpose];
  const resourceMime = resourcePreviewMime(file);

  return (
    <FileManagerDialog title={file.name} onClose={onClose} wide={file.purpose !== 'question_audio'} fillHeight={Boolean(file.resume) || resourceMime === 'application/pdf'}>
      {file.resume && <PrivateResumePreview file={file} />}
      {resourceMime && <ResourceFilePreview file={file} mime={resourceMime} />}
      {file.purpose === 'image' && !file.resume && (
        <div className="grid place-items-center rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-950">
          <img src={file.url} alt={file.name} className="max-h-[63dvh] max-w-full object-contain" />
        </div>
      )}
      {file.purpose === 'video' && (
        <video src={file.url} aria-label={file.name} controls playsInline preload="metadata" className="mx-auto max-h-[63dvh] w-full rounded-xl bg-black" />
      )}
      {file.purpose === 'question_audio' && (
        <div className={`space-y-3 rounded-xl p-4 ${look}`}>
          <Icon aria-hidden="true" className="mx-auto size-9" />
          <audio src={file.url} aria-label={file.name} controls preload="metadata" className="w-full" />
        </div>
      )}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-zinc-400">{label} · {formatMediaSize(file.size)} · {formatMediaDate(file.date)}</p>
        <button type="button" onClick={() => downloadMedia(file)} className={downloadClass}>
          <Download aria-hidden="true" className="size-4" />
          Download
        </button>
      </div>
    </FileManagerDialog>
  );
}
