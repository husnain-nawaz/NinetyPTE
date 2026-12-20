import { useEffect, useState } from 'react';
import { AudioLines, Check, ChevronRight, Download, Eye, FileImage, Film, Link2, Link2Off, MousePointer2, Paperclip, Trash2 } from 'lucide-react';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import FileManagerDialog from './FileManagerDialog';
import { downloadMedia, formatMediaDate, formatMediaSize, questionUsageStatus } from './fileManagerMedia';
import { STORAGE_PROVIDERS, STORAGE_SOURCES } from './fileManagerStorage';

const MEDIA_INFO = {
  image: { label: 'Image', Icon: FileImage, look: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300' },
  question_audio: { label: 'Audio', Icon: AudioLines, look: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  video: { label: 'Video', Icon: Film, look: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300' },
};
const downloadClass = 'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold transition hover:border-teal-500 hover:text-teal-700 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:text-teal-300';
const modifiedTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function FileDetails({ file: selectedFile, onPreview, onQuestionUsage, onDelete, selection, loadQuestionUsage, showQuestionUsage, compact = false }) {
  const [copyStatus, setCopyStatus] = useState('');
  const [attachments, setAttachments] = useState(undefined);
  const assetId = selectedFile?.assetId;
  const purpose = selectedFile?.purpose;
  const loadingUsage = Boolean(loadQuestionUsage && assetId && attachments === undefined);
  const file = selectedFile && attachments !== undefined ? { ...selectedFile, questionAttachments: attachments } : selectedFile;

  useEffect(() => {
    if (!loadQuestionUsage || !assetId) return;
    const request = new AbortController();
    loadQuestionUsage({ purpose, assetId, signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setAttachments(data);
    }).catch(() => {
      if (!request.signal.aborted) setAttachments(null);
    });
    return () => request.abort();
  }, [loadQuestionUsage, assetId, purpose]);

  const info = file && MEDIA_INFO[file.purpose];
  const scrollClass = compact ? 'min-h-0 max-h-[42%] shrink-0 overflow-auto overscroll-contain xl:max-h-none' : '';

  if (!file) {
    return (
      <aside className={`hidden border-l border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 xl:block ${scrollClass}`}>
        <h3 className="text-sm font-bold">File details</h3>
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-950/60">
          <MousePointer2 aria-hidden="true" className="size-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
            {selection ? 'Select a file to preview or use it.' : 'Select a file to preview or download it.'}
          </p>
        </div>
      </aside>
    );
  }

  const { Icon, label, look } = info;
  const usage = questionUsageStatus(file);
  const attachmentCount = file.questionAttachments?.length || 0;
  const tracks = new Set(file.questionAttachments?.flatMap((question) => question.tracks.map(({ id }) => id)));
  const selectButton = selection && (
    <button
      type="button"
      disabled={selection.disabled}
      onClick={() => selection.onChoose(file)}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-2.5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60 xl:w-full ${compact ? 'xl:mt-3' : ''}`}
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
    <aside aria-label="File details" className={`border-b border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 xl:border-b-0 xl:border-l ${compact ? 'space-y-2.5 p-3' : 'space-y-3 p-4'} ${scrollClass}`}>
      <div className="flex min-w-0 items-center gap-3 xl:block">
        <button
          type="button"
          aria-label={`Preview ${file.name}`}
          onClick={() => onPreview(file)}
          className={`grid shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-slate-200 transition hover:border-teal-500 dark:border-zinc-700 xl:w-full ${compact ? 'size-10 xl:h-24' : 'size-14 xl:h-32'} ${look}`}
        >
          {file.purpose === 'image' ? (
            <img src={file.url} alt="" className="h-full w-full object-contain p-1.5" />
          ) : <Icon aria-hidden="true" className="size-7 xl:size-10" />}
        </button>
        <div className={`min-w-0 xl:mt-4 ${compact ? 'flex-1' : ''}`}>
          <h3 title={file.name} className={`text-sm font-bold ${compact ? 'truncate xl:whitespace-normal xl:break-all' : 'break-all'}`}>{file.name}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            {label} · {formatMediaSize(file.size)}
          </p>
        </div>
        {compact && selectButton}
      </div>
      <dl className="hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950/50 xl:flex xl:justify-between xl:gap-3">
        <dt className="text-slate-500 dark:text-zinc-400">Uploaded</dt>
        <dd className="text-right font-semibold">{formatMediaDate(file.date)}</dd>
      </dl>
      {file.storage && (
        <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-zinc-700 dark:bg-zinc-950/50">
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
          <div>
            <dt className="text-slate-500 dark:text-zinc-400">Availability</dt>
            <dd className={`mt-0.5 font-semibold ${file.storage.status === 'available' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
              {file.storage.status === 'available' ? 'Available' : file.storage.status === 'unavailable' ? 'File unavailable' : 'Unverified'}
            </dd>
          </div>
          {file.storage.modifiedAt && (
            <div>
              <dt className="text-slate-500 dark:text-zinc-400">Last modified</dt>
              <dd className="mt-0.5 font-semibold">{modifiedTimeFormat.format(new Date(file.storage.modifiedAt))} · {formatMediaSize(file.storage.byteSize)}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="flex flex-wrap gap-2">
        {!compact && selectButton}
        <button type="button" onClick={() => onPreview(file)} className={selection ? `${downloadClass} xl:w-full` : 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 xl:w-full'}>
          <Eye aria-hidden="true" className="size-4" />
          Preview file
        </button>
        <button type="button" onClick={() => downloadMedia(file)} className={`${downloadClass} xl:flex-1`}>
          <Download aria-hidden="true" className="size-4" />
          Download
        </button>
        <button type="button" onClick={copyLink} className={`${downloadClass} xl:flex-1`}>
          <Link2 aria-hidden="true" className="size-4" />
          Copy link
        </button>
      </div>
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
      {onDelete && <button
        type="button"
        aria-haspopup="dialog"
        disabled={loadingUsage}
        onClick={() => onDelete(file)}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 transition hover:border-rose-400 hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/60"
      >
        <Trash2 aria-hidden="true" className="size-4" />
        Delete file
      </button>}
    </aside>
  );
}

export function FilePreview({ file, onClose }) {
  const { Icon, label, look } = MEDIA_INFO[file.purpose];

  return (
    <FileManagerDialog title={file.name} onClose={onClose} wide={file.purpose !== 'question_audio'}>
      {file.purpose === 'image' && (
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-zinc-400">{label} · {formatMediaSize(file.size)} · {formatMediaDate(file.date)}</p>
        <button type="button" onClick={() => downloadMedia(file)} className={downloadClass}>
          <Download aria-hidden="true" className="size-4" />
          Download
        </button>
      </div>
    </FileManagerDialog>
  );
}
