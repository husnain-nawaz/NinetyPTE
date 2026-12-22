import { useState } from 'react';
import { ArrowLeft, FolderOpen, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { LoadingNumber } from '../../../frontend/src/components/common/LoadingSkeleton';
import FileManagerBrowser from './FileManagerBrowser';
import FileManagerDialog from './FileManagerDialog';
import { FILE_COLLECTIONS, getFileCollection } from './fileManagerCollections';
import { formatMediaSize } from './fileManagerMedia';
import MediaRecycleBin from './MediaRecycleBin';
import MediaUpload, { useMediaUpload } from './MediaUpload';
import { FileDropOverlay, useFileDrop } from './fileDrop';

export default function FileManagerPanel({
  darkMode, advanced, canDelete, folderId, activeFolder, advancedCollection, onRefreshStorage, onOpenAdvancedFiles,
}) {
  const [basicCollection, setBasicCollection] = useState('all');
  const [recycleBinOpen, setRecycleBinOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const showRecycleBin = canDelete && recycleBinOpen;
  const refreshFiles = () => {
    setRefreshVersion((version) => version + 1);
    onRefreshStorage?.();
  };
  const { progress, summary: uploadSummary, uploadFiles, clearSummary } = useMediaUpload(refreshFiles);
  const openUpload = () => { clearSummary(); setUploadOpen(true); };
  const { dragging, handlers } = useFileDrop((dropped) => {
    setUploadOpen(true);
    uploadFiles(dropped);
  }, Boolean(progress) || showRecycleBin);
  const currentCollection = getFileCollection(advanced ? advancedCollection : basicCollection);
  const folderPath = [];
  for (let folder = activeFolder; folder?.parent; folder = folder.parent) folderPath.unshift(folder.label);
  const storagePath = folderPath.join(' / ');

  return (
    <>
      <FileManagerBrowser
        collection={currentCollection}
        darkMode={darkMode}
        onUpload={openUpload}
        canDelete={canDelete}
        allowBulkDownload
        showSummary
        advanced={advanced}
        folderId={folderId}
        activeFolder={activeFolder}
        onRefresh={onRefreshStorage}
        refreshVersion={refreshVersion}
      >
        {({ explorer, summary, summaryLoading }) => {
          const counts = summary?.counts;
          const total = summary?.total;
          return (
            <section aria-labelledby="file-manager-heading" {...handlers} className="relative">
              <header className="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#10273a] via-[#123447] to-[#12594f] px-5 py-3.5 text-white shadow-sm sm:px-6 sm:py-4">
                <div aria-hidden="true" className="pointer-events-none absolute -top-36 right-6 size-80 rounded-full border border-white/12 shadow-[0_0_0_28px_#ffffff09,0_0_0_56px_#ffffff08]" />
                <div className="relative flex flex-wrap items-center justify-between gap-5">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="hidden size-12 shrink-0 place-items-center rounded-xl border border-teal-200/20 bg-teal-200/10 text-teal-100 min-[420px]:grid">
                      <FolderOpen aria-hidden="true" className="size-6" />
                    </div>
                    <div className="min-w-0">
                      <h1 id="file-manager-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">
                        <span key={String(advanced)} className="super-admin-panel-enter inline-block">{advanced ? 'Advanced File Manager' : 'File Manager'}</span>
                      </h1>
                      {!showRecycleBin && <p title={storagePath || undefined} className="mt-1 min-h-5 truncate text-sm text-teal-50/85">
                        {storagePath || (
                          <LoadingNumber
                            loading={summaryLoading}
                            value={summary && `${total} ${total === 1 ? 'file' : 'files'} · ${formatMediaSize(summary.bytes)}`}
                            fallback={null}
                            className="w-[16ch] [--skeleton-base:#ffffff55]"
                          />
                        )}
                      </p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canDelete && (
                      <button type="button" onClick={() => setRecycleBinOpen(open => !open)} className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-teal-200/40 bg-white/10 px-3.5 py-2.5 text-sm font-bold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-200">
                        {showRecycleBin ? <ArrowLeft aria-hidden="true" className="size-4" /> : <Trash2 aria-hidden="true" className="size-4" />}
                        {showRecycleBin ? 'Back to files' : 'Recycle Bin'}
                      </button>
                    )}
                    {!showRecycleBin && !advanced && (
                      <button type="button" onClick={onOpenAdvancedFiles} className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-teal-200/40 bg-white/10 px-3.5 py-2.5 text-sm font-bold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-200">
                        <SlidersHorizontal aria-hidden="true" className="size-4" />
                        Advanced File Manager
                      </button>
                    )}
                    {!showRecycleBin && <button type="button" onClick={openUpload} className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#b5f5df] px-4 py-2.5 text-sm font-bold text-[#113d32] shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-200">
                      <Upload aria-hidden="true" className="size-4" />
                      Upload files
                    </button>}
                  </div>
                </div>
              </header>

              <div hidden={showRecycleBin}>
                <div className="super-admin-file-collections -mx-1" inert={advanced}>
                  <div className="min-h-0 overflow-hidden">
                    <div role="group" aria-label="File collections" className="grid grid-cols-2 gap-2.5 px-1 pt-3 sm:pt-4 md:grid-cols-4">
                      {FILE_COLLECTIONS.map(({ id, label, Icon, accent }) => {
                        const count = id === 'all' ? total : counts && (counts[id] ?? 0);
                        return (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={basicCollection === id}
                            onClick={() => setBasicCollection(id)}
                            className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-xs transition hover:border-teal-500 aria-pressed:border-teal-600 aria-pressed:bg-teal-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-500 dark:aria-pressed:border-teal-500 dark:aria-pressed:bg-teal-950/55 sm:p-3"
                          >
                            <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${accent}`}>
                              <Icon aria-hidden="true" className="size-[17px]" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-bold">{label}</span>
                              <span className="block truncate text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                                <LoadingNumber
                                  loading={summaryLoading}
                                  value={count == null ? null : `${count} ${count === 1 ? 'file' : 'files'}`}
                                  fallback="Count unavailable"
                                  className="w-[8ch]"
                                />
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-3 sm:mt-4">{explorer}</div>
                {dragging && !showRecycleBin && <FileDropOverlay label="Drop files to upload" />}
              </div>
              {showRecycleBin && <MediaRecycleBin darkMode={darkMode} onUpdate={refreshFiles} />}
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
