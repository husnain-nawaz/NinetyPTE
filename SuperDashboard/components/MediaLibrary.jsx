import { Fragment, useEffect, useRef, useState } from 'react';
import { ArrowDownUp, CalendarDays, ChevronLeft, ChevronRight, FileType, Image, LoaderCircle, Music, Search, Upload, Video, X } from 'lucide-react';
import { fetchMediaLibrary, uploadLibraryFile } from '../services/superAdminApi';
import { notify } from '../../frontend/src/notifications';

const TYPES = { image: 'Image', question_audio: 'Audio', video: 'Video' };
const FILE_TYPES = { image: 'image/*', question_audio: 'audio/*,.webm,.m4a,.opus', video: 'video/mp4,video/webm,.mp4,.webm' };
const controlClass = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-[#14171c]';
const DEFAULT_FILTERS = { purpose: '', search: '', mimeType: '', days: '', sort: 'newest', pageSize: 12 };

export function LibraryUpload({ onComplete }) {
  const [progress, setProgress] = useState(null);
  const [summary, setSummary] = useState(null);
  const uploadingRef = useRef(false);

  const uploadFiles = async (files) => {
    if (uploadingRef.current || !files.length) return;
    uploadingRef.current = true;
    setSummary(null);
    let added = 0;
    let reused = 0;
    const failures = [];
    try {
      for (const [index, file] of files.entries()) {
        setProgress({ current: index + 1, total: files.length });
        try {
          const result = await uploadLibraryFile(file);
          if (result.reused) reused += 1;
          else added += 1;
        } catch (error) {
          failures.push(`${file.name} — ${error.message || 'Upload failed.'}`);
        }
      }
      setSummary({ added, reused, failures });
      if (added > 0) {
        notify.created(`Uploaded ${added} file(s) to Media Library.`, { recordAdmin: true, section: 'Media Library' });
      }
      if (added || reused) onComplete();
    } finally {
      uploadingRef.current = false;
      setProgress(null);
    }
  };

  return (
    <div className="space-y-2">
      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          uploadFiles(Array.from(event.dataTransfer.files));
        }}
        className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-dashed border-cyan-400/60 bg-cyan-50/60 px-4 py-4 text-sm focus-within:ring-2 focus-within:ring-cyan-500 dark:bg-cyan-950/20"
      >
        <span className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-3.5 py-2 text-xs font-semibold text-white">
          <Upload aria-hidden="true" className="size-4" /> Upload media
        </span>
        <span role="status" className="text-slate-600 dark:text-zinc-300">
          {progress ? `Uploading ${progress.current} of ${progress.total}…` : 'Choose or drop images, audio or MP4/WebM videos. Up to 8 MB per file.'}
        </span>
        <input
          aria-label="Upload images, audio or videos"
          type="file"
          multiple
          accept={Object.values(FILE_TYPES).join(',')}
          className="sr-only"
          disabled={Boolean(progress)}
          onChange={(event) => {
            const input = event.currentTarget;
            const files = Array.from(input.files || []);
            input.value = '';
            uploadFiles(files);
          }}
        />
      </label>
      {summary && (
        <div role="status" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-zinc-700">
          {summary.added} uploaded · {summary.reused} already in the library · {summary.failures.length} failed
          {summary.failures.length > 0 && (
            <ul className="mt-1 space-y-1 text-xs text-rose-700 dark:text-rose-300">
              {summary.failures.map((failure, index) => <li key={index}>{failure}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function MediaLibrary({ fixedPurpose, onSelect }) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [pageNumber, setPageNumber] = useState(1);
  const [page, setPage] = useState(null);
  const [formats, setFormats] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [requestVersion, setRequestVersion] = useState(0);
  const requestRef = useRef(null);
  const resultsRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = setTimeout(() => {
      fetchMediaLibrary({
        ...filters, purpose: fixedPurpose || filters.purpose, search: filters.search.trim(),
        page: pageNumber, signal: controller.signal,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            if (resultsRef.current) resultsRef.current.scrollTop = 0;
            setPage(result);
            setFormats(result.formats || []);
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) setError(err.message || 'Unable to load the library.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fixedPurpose, filters, pageNumber, requestVersion]);

  const requestPage = (nextPage) => {
    requestRef.current?.abort();
    setLoading(true);
    setError('');
    setPageNumber(nextPage);
    setRequestVersion((version) => version + 1);
  };

  const changeFilters = (changes) => {
    setFilters((previous) => ({ ...previous, ...changes }));
    requestPage(1);
  };

  const clearFilters = () => {
    setFilters((previous) => ({ ...DEFAULT_FILTERS, pageSize: previous.pageSize }));
    requestPage(1);
  };

  const currentPage = page?.page || pageNumber;
  const totalPages = page?.totalPages || currentPage;
  const pageLinks = [...new Set([1, Math.max(1, currentPage - 1), currentPage, Math.min(totalPages, currentPage + 1), totalPages])];
  const firstFile = (currentPage - 1) * (page?.pageSize || filters.pageSize) + 1;
  const hasFilters = Boolean(filters.search || filters.purpose || filters.mimeType || filters.days || filters.sort !== 'newest');
  const canChangePage = Boolean(page && !loading && !error);

  return (
    <div className={`flex min-w-0 flex-col gap-3 ${fixedPurpose ? 'min-h-[24rem] flex-1' : ''}`}>
      {!fixedPurpose && (
        <LibraryUpload onComplete={clearFilters} />
      )}
      <div className="shrink-0 space-y-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3 dark:border-zinc-800 dark:bg-zinc-900/55">
        <div className="flex items-center gap-2.5">
          <label className="relative block min-w-0 flex-1">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search library files"
              placeholder="Search files or transcripts"
              value={filters.search}
              maxLength={150}
              onChange={(event) => changeFilters({ search: event.target.value })}
              className={`${controlClass} w-full pl-9`}
            />
          </label>
          <button type="button" disabled={!hasFilters} className="shrink-0 cursor-pointer rounded-lg px-2 py-2 text-xs font-semibold text-cyan-700 hover:bg-cyan-100/80 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent dark:text-cyan-300 dark:hover:bg-cyan-950" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
        <div className={`grid grid-cols-2 gap-2.5 ${fixedPurpose ? 'sm:grid-cols-3' : 'md:grid-cols-4'}`}>
          {!fixedPurpose && (
            <label className="grid min-w-0 gap-1 text-xs font-medium">
              Media type
              <select
                value={filters.purpose}
                onChange={(event) => { setFormats([]); changeFilters({ purpose: event.target.value, mimeType: '' }); }}
                className={`${controlClass} w-full truncate`}
              >
                <option value="">All files</option>
                <option value="image">Images</option>
                <option value="question_audio">Audio</option>
                <option value="video">Videos</option>
              </select>
            </label>
          )}
          <label className="grid min-w-0 gap-1 text-xs font-medium">
            <span className="flex items-center gap-1"><FileType className="size-3.5" /> File format</span>
            <select className={`${controlClass} w-full truncate`} value={filters.mimeType} onChange={(event) => changeFilters({ mimeType: event.target.value })}>
              <option value="">All formats</option>
              {formats.map((format) => <option key={format} value={format}>{format}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-medium">
            <span className="flex items-center gap-1"><CalendarDays className="size-3.5" /> Uploaded</span>
            <select className={`${controlClass} w-full truncate`} value={filters.days} onChange={(event) => changeFilters({ days: event.target.value })}>
              <option value="">Any time</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-medium">
            <span className="flex items-center gap-1"><ArrowDownUp className="size-3.5" /> Sort by</span>
            <select className={`${controlClass} w-full truncate`} value={filters.sort} onChange={(event) => changeFilters({ sort: event.target.value })}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">File name</option>
              <option value="largest">Largest first</option>
              <option value="smallest">Smallest first</option>
            </select>
          </label>
        </div>
      </div>

      <div
        ref={resultsRef}
        aria-busy={loading}
        className={`overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 [scrollbar-gutter:stable] dark:border-zinc-800 dark:bg-zinc-900/35 ${
          fixedPurpose ? 'min-h-28 flex-1' : 'h-[clamp(16rem,52dvh,34rem)]'
        }`}
      >
        {error ? (
          <div className="grid min-h-full place-content-center justify-items-center gap-3 px-4 py-6 text-center text-sm" role="alert">
            <p>{error}</p>
            <button type="button" className={`${controlClass} cursor-pointer`} onClick={() => requestPage(pageNumber)}>Retry</button>
          </div>
        ) : !page || !page.items.length ? (
          <div className="grid min-h-full place-content-center justify-items-center gap-2 px-4 py-6 text-center">
            {loading && <LoaderCircle aria-hidden="true" className="size-5 text-cyan-600 motion-safe:animate-spin" />}
            <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
              {loading ? 'Loading files…' : 'No files match these filters.'}
            </p>
          </div>
        ) : (
        <ul inert={loading} className={`grid gap-3 transition-opacity duration-150 motion-reduce:transition-none sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-50' : 'opacity-100'}`}>
          {page.items.map((item) => {
            const name = item.originalName || item.assetKey;
            const isImage = item.purpose === 'image';
            const isVideo = item.purpose === 'video';
            const kind = TYPES[item.purpose];
            const Icon = isImage ? Image : isVideo ? Video : Music;
            return (
              <li key={item.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#14171c]">
                {isImage ? (
                  <img src={item.fileUrl} alt={name} loading="lazy" className="h-32 w-full rounded-lg bg-slate-50 object-contain dark:bg-zinc-900" />
                ) : isVideo ? (
                  <video aria-label={`Preview ${name}`} src={item.fileUrl} controls playsInline preload="none" className="h-32 w-full rounded-lg bg-black" />
                ) : (
                  <audio aria-label={`Preview ${name}`} src={item.fileUrl} controls preload="none" className="h-10 w-full" />
                )}
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p title={name} className={`truncate font-semibold ${item.originalName ? 'text-sm' : 'font-mono text-xs'}`}>{name}</p>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                      <p className="truncate">
                        {kind} · {Math.max(1, Math.round(Number(item.byteSize) / 1024))} KB
                        {item.createdAt && ` · ${new Date(item.createdAt).toLocaleDateString()}`}
                      </p>
                    </div>
                    {item.transcriptPreview && <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-zinc-400">{item.transcriptPreview}</p>}
                  </div>
                  {onSelect && (
                    <button
                      type="button"
                      aria-label={`Use ${name}`}
                      onClick={() => onSelect(item)}
                      className="shrink-0 cursor-pointer rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700"
                    >
                      Use {kind.toLowerCase()}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        )}
      </div>

      <nav aria-label="Library pages" className="flex shrink-0 flex-col gap-2 border-t border-slate-200 pt-3 text-sm dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs">
            Files per page
            <select className={controlClass} value={filters.pageSize} onChange={(event) => changeFilters({ pageSize: Number(event.target.value) })}>
              {[12, 24, 48].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <p role="status" className="flex min-w-0 items-center gap-1.5 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
            {loading && <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 text-cyan-600 motion-safe:animate-spin" />}
            <span className="truncate">
              {loading ? 'Updating results…' : error ? 'Results unavailable' :
                page?.total ? `${firstFile}–${firstFile + page.items.length - 1} of ${page.total} files` : '0 files'}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-1">
          <button type="button" aria-label="Previous page" disabled={!canChangePage || currentPage <= 1} onClick={() => requestPage(currentPage - 1)} className={`${controlClass} cursor-pointer disabled:opacity-40`}><ChevronLeft className="size-4" /></button>
          {pageLinks.map((number, index) => (
            <Fragment key={number}>
              {number - pageLinks[index - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
              <button
                type="button"
                aria-label={`Page ${number}`}
                aria-current={number === currentPage ? 'page' : undefined}
                disabled={!canChangePage}
                onClick={() => { if (number !== currentPage) requestPage(number); }}
                className={`min-w-7 cursor-pointer rounded-lg border px-1 py-2 text-xs font-semibold sm:min-w-9 ${number === currentPage ? 'border-cyan-600 bg-cyan-700 text-white' : 'border-slate-200 hover:bg-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-800'}`}
              >
                {number}
              </button>
            </Fragment>
          ))}
          <button type="button" aria-label="Next page" disabled={!canChangePage || currentPage >= totalPages} onClick={() => requestPage(currentPage + 1)} className={`${controlClass} cursor-pointer disabled:opacity-40`}><ChevronRight className="size-4" /></button>
        </div>
      </nav>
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
      className="m-auto h-[calc(100dvh-1.5rem)] max-h-[48rem] w-[calc(100%-1.5rem)] max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl open:flex open:flex-col backdrop:bg-slate-950/55 sm:h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] dark:border-zinc-800 dark:bg-[#0d0f12] dark:text-zinc-100"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-5 dark:border-zinc-800 dark:bg-[#0d0f12]">
        <h2 id="media-library-title" className="font-bold">{type} Library</h2>
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-700">
            <Upload aria-hidden="true" className="size-3.5" />
            {uploading ? 'Uploading…' : `Upload ${type.toLowerCase()}`}
            <input type="file" accept={FILE_TYPES[purpose]} disabled={uploading} onChange={onUpload} className="sr-only" />
          </label>
          <button type="button" aria-label="Close library" className={`${controlClass} cursor-pointer`} onClick={onClose}><X className="size-4" /></button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4">
        {uploadError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950 dark:text-rose-200">{uploadError}</p>}
        <MediaLibrary fixedPurpose={purpose} onSelect={uploading ? null : onSelect} />
      </div>
    </dialog>
  );
}
