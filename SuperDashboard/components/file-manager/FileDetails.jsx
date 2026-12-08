import { useState } from 'react';
import { AudioLines, Download, Eye, FileImage, Film, Link2, MousePointer2 } from 'lucide-react';
import FileManagerDialog from './FileManagerDialog';
import { downloadMedia, formatMediaDate, formatMediaSize } from './fileManagerMedia';

const MEDIA_INFO = {
  image: { label: 'Image', Icon: FileImage, look: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300' },
  question_audio: { label: 'Audio', Icon: AudioLines, look: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  video: { label: 'Video', Icon: Film, look: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300' },
};
const downloadClass = 'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold transition hover:border-teal-500 hover:text-teal-700 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:text-teal-300';

export default function FileDetails({ file, onPreview }) {
  const [copyStatus, setCopyStatus] = useState('');
  const info = file && MEDIA_INFO[file.purpose];

  if (!file) {
    return (
      <aside className="hidden border-l border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 xl:block">
        <h3 className="text-sm font-bold">File details</h3>
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-950/60">
          <MousePointer2 aria-hidden="true" className="size-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">Select a file to preview or download it.</p>
        </div>
      </aside>
    );
  }

  const { Icon, label, look } = info;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(new URL(file.url, window.location.origin).href);
      setCopyStatus('Link copied');
    } catch {
      setCopyStatus('Could not copy link');
    }
  };

  return (
    <aside aria-label="File details" className="space-y-3 border-b border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 xl:border-b-0 xl:border-l">
      <div className="flex min-w-0 items-center gap-3 xl:block">
        <button
          type="button"
          aria-label={`Preview ${file.name}`}
          onClick={() => onPreview(file)}
          className={`grid size-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-slate-200 transition hover:border-teal-500 dark:border-zinc-700 xl:h-32 xl:w-full ${look}`}
        >
          {file.purpose === 'image' ? (
            <img src={file.url} alt="" className="h-full w-full object-contain p-1.5" />
          ) : <Icon aria-hidden="true" className="size-7 xl:size-10" />}
        </button>
        <div className="min-w-0 xl:mt-4">
          <h3 className="break-all text-sm font-bold">{file.name}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            {label} · {formatMediaSize(file.size)}
          </p>
        </div>
      </div>
      <dl className="hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950/50 xl:flex xl:justify-between xl:gap-3">
        <dt className="text-slate-500 dark:text-zinc-400">Uploaded</dt>
        <dd className="text-right font-semibold">{formatMediaDate(file.date)}</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onPreview(file)} className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 xl:w-full">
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
