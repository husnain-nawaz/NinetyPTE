import { useEffect, useRef, useState } from 'react';
import { Archive, LoaderCircle } from 'lucide-react';
import { MAX_BULK_DOWNLOAD_FILES, MIN_BULK_DOWNLOAD_FILES } from '../../../backend/shared/mediaDownload.js';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import { downloadMediaArchive, formatMediaSize, MEDIA_TYPES } from './fileManagerMedia';

const ACTION = 'cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:border-teal-500 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700';

export default function BulkFileDownload({ files, loading }) {
  const [selected, setSelected] = useState(() => new Set());
  const [feedback, setFeedback] = useState(null);
  const [pending, setPending] = useState(false);
  const request = useRef(null);
  const full = selected.size >= MAX_BULK_DOWNLOAD_FILES;
  const hasUnselected = files.some(({ assetId }) => !selected.has(assetId));

  useEffect(() => () => request.current?.abort(), []);

  function toggle(assetId) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(assetId)) next.delete(assetId);
      else if (next.size < MAX_BULK_DOWNLOAD_FILES) next.add(assetId);
      return next;
    });
    setFeedback(null);
  }

  function selectPage() {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const { assetId } of files) {
        if (next.size >= MAX_BULK_DOWNLOAD_FILES) break;
        next.add(assetId);
      }
      return next;
    });
    setFeedback(null);
  }

  async function download() {
    if (request.current || selected.size < MIN_BULK_DOWNLOAD_FILES) return;
    const controller = new AbortController();
    request.current = controller;
    setFeedback(null);
    setPending(true);
    try {
      await downloadMediaArchive(selected, controller.signal);
      if (!controller.signal.aborted) setFeedback({ message: 'ZIP download started.' });
    } catch (error) {
      if (!controller.signal.aborted) setFeedback({ error: error.message || 'Could not prepare the ZIP.' });
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <>
      <div className="sticky top-0 z-10 space-y-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p aria-live="polite" className="text-sm font-bold tabular-nums">{selected.size} / {MAX_BULK_DOWNLOAD_FILES} selected</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={ACTION} onClick={selectPage} disabled={pending || full || loading || !hasUnselected}>Select page</button>
            <button type="button" className={ACTION} disabled={pending || !selected.size}
              onClick={() => { setSelected(new Set()); setFeedback(null); }}>Clear selection</button>
            <button type="button" onClick={download} disabled={pending || selected.size < MIN_BULK_DOWNLOAD_FILES}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-default disabled:opacity-50">
              {pending ? <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" /> : <Archive aria-hidden="true" className="size-3.5" />}
              {pending ? 'Checking files…' : 'Download ZIP'}
            </button>
          </div>
        </div>
        {feedback?.error ? <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{feedback.error}</p>
          : <p role="status" className="text-xs text-slate-600 dark:text-zinc-400">{feedback?.message || `Choose ${MIN_BULK_DOWNLOAD_FILES} to ${MAX_BULK_DOWNLOAD_FILES} files across pages.`}</p>}
      </div>
      {loading ? <FileExplorerSkeleton mode="table" /> : files.length ? (
        <ul aria-label="Files available to select" className="divide-y divide-slate-200/80 dark:divide-zinc-800">
          {files.map(({ assetId, name, size, purpose }) => {
            const checked = selected.has(assetId);
            return (
              <li key={assetId}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-4 py-2 text-sm has-checked:bg-teal-50 has-disabled:cursor-default dark:has-checked:bg-teal-950/45">
                  <input type="checkbox" className="size-4 shrink-0 accent-teal-700" checked={checked}
                    disabled={pending || (full && !checked)} onChange={() => toggle(assetId)} />
                  <span className="min-w-0 flex-1 break-words font-semibold">{name}</span>
                  <span aria-hidden="true" className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                    <span className="hidden sm:inline">{MEDIA_TYPES[purpose]?.label} · </span>{formatMediaSize(size)}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : <p className="px-4 py-6 text-center text-sm text-slate-600 dark:text-zinc-400">No files on this page.</p>}
    </>
  );
}
