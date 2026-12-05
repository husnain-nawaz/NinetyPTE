import { useEffect, useRef, useState } from 'react';
import { Image, Music, Search, Upload, X } from 'lucide-react';
import { fetchMediaLibrary } from '../services/superAdminApi';

const TYPES = { image: 'Image', question_audio: 'Audio' };
const controlClass = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-[#14171c]';

export default function MediaLibrary({ fixedPurpose, onSelect }) {
  const [purpose, setPurpose] = useState('');
  const [search, setSearch] = useState('');
  const [cursors, setCursors] = useState([null]);
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const [requestVersion, setRequestVersion] = useState(0);
  const selectedPurpose = fixedPurpose || purpose;
  const cursor = cursors.at(-1);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchMediaLibrary({ purpose: selectedPurpose, search: search.trim(), beforeId: cursor, signal: controller.signal })
        .then((result) => {
          if (!controller.signal.aborted) setPage(result);
        })
        .catch((err) => {
          if (!controller.signal.aborted) setError(err.message || 'Unable to load the library.');
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedPurpose, search, cursor, requestVersion]);

  const requestPage = (nextCursors) => {
    setPage(null);
    setError('');
    setCursors(nextCursors);
    setRequestVersion((version) => version + 1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-40 flex-1">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search library files"
            placeholder="Search files or transcripts"
            value={search}
            maxLength={150}
            onChange={(event) => { setSearch(event.target.value); requestPage([null]); }}
            className={`${controlClass} w-full pl-9`}
          />
        </label>
        {!fixedPurpose && (
          <select
            aria-label="Media type"
            value={purpose}
            onChange={(event) => { setPurpose(event.target.value); requestPage([null]); }}
            className={controlClass}
          >
            <option value="">All files</option>
            <option value="image">Images</option>
            <option value="question_audio">Audio</option>
          </select>
        )}
      </div>

      {error ? (
        <div className="flex items-center gap-3 py-6 text-sm" role="alert">
          <span>{error}</span>
          <button type="button" className={`${controlClass} cursor-pointer`} onClick={() => requestPage(cursors)}>Retry</button>
        </div>
      ) : !page ? (
        <p role="status" className="py-8 text-sm text-slate-500 dark:text-zinc-400">Loading files…</p>
      ) : !page.items.length ? (
        <p role="status" className="py-8 text-sm text-slate-500 dark:text-zinc-400">No files match these filters.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {page.items.map((item) => {
            const name = item.originalName || item.assetKey;
            const isImage = item.purpose === 'image';
            const Icon = isImage ? Image : Music;
            return (
              <li key={item.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#14171c]">
                {isImage ? (
                  <img src={item.fileUrl} alt={name} loading="lazy" className="h-32 w-full rounded-lg bg-slate-50 object-contain dark:bg-zinc-900" />
                ) : (
                  <audio aria-label={`Preview ${name}`} src={item.fileUrl} controls preload="none" className="h-10 w-full" />
                )}
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p title={name} className="truncate text-sm font-semibold">{name}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                      <Icon aria-hidden="true" className="size-3.5" />
                      {TYPES[item.purpose]} · {Math.max(1, Math.round(Number(item.byteSize) / 1024))} KB
                      {item.createdAt && ` · ${new Date(item.createdAt).toLocaleDateString()}`}
                    </p>
                    {item.transcriptPreview && <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-zinc-400">{item.transcriptPreview}</p>}
                  </div>
                  {onSelect && (
                    <button
                      type="button"
                      aria-label={`Use ${name}`}
                      onClick={() => onSelect(item)}
                      className="shrink-0 cursor-pointer rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700"
                    >
                      Use {isImage ? 'image' : 'audio'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {(cursors.length > 1 || page?.nextCursor) && (
        <nav aria-label="Library pages" className="flex items-center justify-end gap-3 text-sm">
          <button type="button" className={`${controlClass} cursor-pointer disabled:opacity-40`} disabled={cursors.length === 1} onClick={() => requestPage(cursors.slice(0, -1))}>Previous</button>
          <span>Page {cursors.length}</span>
          <button type="button" className={`${controlClass} cursor-pointer disabled:opacity-40`} disabled={!page?.nextCursor} onClick={() => requestPage([...cursors, page.nextCursor])}>Next</button>
        </nav>
      )}
    </div>
  );
}

export function MediaLibraryDialog({ purpose, onSelect, onClose, onUpload, uploading, uploadError }) {
  const dialogRef = useRef(null);
  const type = TYPES[purpose];
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="media-library-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55 dark:border-zinc-800 dark:bg-[#0d0f12] dark:text-zinc-100"
    >
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-[#0d0f12]">
        <h2 id="media-library-title" className="font-bold">{type} Library</h2>
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-700">
            <Upload aria-hidden="true" className="size-3.5" />
            {uploading ? 'Uploading…' : `Upload ${type.toLowerCase()}`}
            <input type="file" accept={purpose === 'image' ? 'image/*' : 'audio/*'} disabled={uploading} onChange={onUpload} className="sr-only" />
          </label>
          <button type="button" aria-label="Close library" className={`${controlClass} cursor-pointer`} onClick={onClose}><X className="size-4" /></button>
        </div>
      </header>
      <div className="space-y-4 p-5">
        {uploadError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950 dark:text-rose-200">{uploadError}</p>}
        <MediaLibrary fixedPurpose={purpose} onSelect={uploading ? null : onSelect} />
      </div>
    </dialog>
  );
}
