import { useState } from 'react';
import { AudioLines, Film, FolderOpen, Image, LayoutGrid, SlidersHorizontal, Upload } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import FileManagerBrowser from './FileManagerBrowser';
import FileManagerDialog from './FileManagerDialog';
import { formatMediaSize } from './fileManagerMedia';
import MediaUpload, { useMediaUpload } from './MediaUpload';
import StorageFolders from './StorageFolders';
import { FileDropOverlay, useFileDrop } from './fileDrop';

const COLLECTIONS = [
  { id: 'all', label: 'All files', Icon: LayoutGrid, accent: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300' },
  { id: 'image', label: 'Images', Icon: Image, accent: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' },
  { id: 'question_audio', label: 'Audio', Icon: AudioLines, accent: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  { id: 'video', label: 'Videos', Icon: Film, accent: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
];

export default function FileManagerPanel({ darkMode, advanced, canDelete }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [collection, setCollection] = useState('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const { progress, summary: uploadSummary, uploadFiles, clearSummary } = useMediaUpload(() => setRefreshVersion((version) => version + 1));
  const openUpload = () => { clearSummary(); setUploadOpen(true); };
  const { dragging, handlers } = useFileDrop((dropped) => {
    setUploadOpen(true);
    uploadFiles(dropped);
  }, Boolean(progress));
  const folderId = searchParams.get('folder') || '/';
  const modeParams = new URLSearchParams(searchParams);
  modeParams.delete('folder');
  if (advanced) modeParams.delete('mode');
  else modeParams.set('mode', 'advanced');
  const openFolder = (id) => {
    setCollection('all');
    setSearchParams((params) => {
      const next = new URLSearchParams(params);
      if (id === '/') next.delete('folder');
      else next.set('folder', id);
      return next;
    });
  };

  const currentCollection = COLLECTIONS.find(({ id }) => id === collection);

  return (
    <>
      <FileManagerBrowser
        collection={currentCollection}
        darkMode={darkMode}
        onUpload={openUpload}
        canDelete={canDelete}
        showSummary
        advanced={advanced}
        folderId={folderId}
        refreshVersion={refreshVersion}
      >
        {({ explorer, summary, activeFolder, storageError, checkedAt, refresh }) => {
          const inFolder = Boolean(activeFolder?.parent);
          const counts = inFolder ? activeFolder.counts : summary?.counts;
          const total = inFolder ? Object.values(counts).reduce((sum, count) => sum + count, 0) : summary?.total;
          return (
            <section aria-labelledby="file-manager-heading" {...handlers} className="relative space-y-3 sm:space-y-4">
              <header className="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#10273a] via-[#123447] to-[#12594f] px-5 py-3.5 text-white shadow-sm sm:px-6 sm:py-4">
                <div aria-hidden="true" className="pointer-events-none absolute -top-36 right-6 size-80 rounded-full border border-white/12 shadow-[0_0_0_28px_#ffffff09,0_0_0_56px_#ffffff08]" />
                <div className="relative flex flex-wrap items-center justify-between gap-5">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="hidden size-12 shrink-0 place-items-center rounded-xl border border-teal-200/20 bg-teal-200/10 text-teal-100 min-[420px]:grid">
                      <FolderOpen aria-hidden="true" className="size-6" />
                    </div>
                    <div className="min-w-0">
                      <h1 id="file-manager-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">{advanced ? 'Advanced File Manager' : 'File Manager'}</h1>
                      <p className="mt-1 min-h-5 text-sm text-teal-50/85">
                        {summary && `${summary.total} ${summary.total === 1 ? 'file' : 'files'} · ${formatMediaSize(summary.bytes)}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to={{ search: modeParams.toString() }}
                      className="inline-flex items-center gap-2 rounded-xl border border-teal-200/40 bg-white/10 px-3.5 py-2.5 text-sm font-bold text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-200"
                    >
                      <SlidersHorizontal aria-hidden="true" className="size-4" />
                      {advanced ? 'Back to File Manager' : 'Advanced File Manager'}
                    </Link>
                    <button type="button" onClick={openUpload} className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#b5f5df] px-4 py-2.5 text-sm font-bold text-[#113d32] shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-200">
                      <Upload aria-hidden="true" className="size-4" />
                      Upload files
                    </button>
                  </div>
                </div>
              </header>

              {activeFolder && <StorageFolders folder={activeFolder} onOpen={openFolder} refreshedAt={checkedAt} />}
              {advanced && !activeFolder && !storageError && (
                <div role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">Checking storage folders…</div>
              )}
              {storageError && (
                <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:text-rose-200">
                  {storageError}
                  <button type="button" onClick={refresh} className="cursor-pointer font-bold underline">Retry</button>
                </div>
              )}

              <div role="group" aria-label="File collections" className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                {COLLECTIONS.map(({ id, label, Icon, accent }) => {
                  const count = id === 'all' ? total : counts && (counts[id] ?? 0);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={collection === id}
                      onClick={() => setCollection(id)}
                      className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-xs transition hover:border-teal-500 aria-pressed:border-teal-600 aria-pressed:bg-teal-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-500 dark:aria-pressed:border-teal-500 dark:aria-pressed:bg-teal-950/55 sm:p-3"
                    >
                      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${accent}`}>
                        <Icon aria-hidden="true" className="size-[17px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{label}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-zinc-400">
                          {count ?? '—'} {count === 1 ? 'file' : 'files'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {explorer}
              {dragging && <FileDropOverlay label="Drop files to upload" />}
            </section>
          );
        }}
      </FileManagerBrowser>

      {uploadOpen && (
        <FileManagerDialog title="Upload files" onClose={() => setUploadOpen(false)} busy={Boolean(progress)} onDropFiles={uploadFiles} dropLabel="Drop files to upload">
          <MediaUpload progress={progress} summary={uploadSummary} uploadFiles={uploadFiles} />
        </FileManagerDialog>
      )}
    </>
  );
}
