import { useMemo, useState } from 'react';
import { AudioLines, Film, FolderOpen, Image, LayoutGrid, SlidersHorizontal, Upload } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoadingNumber } from '../../../frontend/src/components/common/LoadingSkeleton';
import FileExplorer from './FileExplorer';
import FileManagerDialog from './FileManagerDialog';
import { FilePreview } from './FileDetails';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { formatMediaSize } from './fileManagerMedia';
import { buildStorageTree } from './fileManagerStorage';
import MediaUpload, { useMediaUpload } from './MediaUpload';
import MediaDeletionDialog from './MediaDeletionDialog';
import StorageFolders from './StorageFolders';
import useFileManagerMedia from './useFileManagerMedia';
import { FileDropOverlay, useFileDrop } from './fileDrop';

const COLLECTIONS = [
  { id: 'all', label: 'All files', Icon: LayoutGrid, accent: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300' },
  { id: 'image', label: 'Images', Icon: Image, accent: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' },
  { id: 'question_audio', label: 'Audio', Icon: AudioLines, accent: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  { id: 'video', label: 'Videos', Icon: Film, accent: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
];

export default function FileManagerPanel({ darkMode, advanced }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { files, error, loading, refresh, refreshedAt, removeFile } = useFileManagerMedia(undefined, { advanced });
  const [collection, setCollection] = useState('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [deleteFile, setDeleteFile] = useState(null);
  const { progress, summary, uploadFiles, clearSummary } = useMediaUpload(refresh);
  const openUpload = () => { clearSummary(); setUploadOpen(true); };
  const { dragging, handlers } = useFileDrop((dropped) => {
    setUploadOpen(true);
    uploadFiles(dropped);
  }, Boolean(progress));
  const storageTree = useMemo(() => advanced ? buildStorageTree(files) : null, [advanced, files]);
  const folder = storageTree && (storageTree.get(searchParams.get('folder')) || storageTree.get('/'));
  const visibleFiles = folder?.parent ? folder.files : files;
  const openFolder = (id) => {
    setCollection('all');
    setSearchParams({ view: 'file-manager', mode: 'advanced', ...(id !== '/' && { folder: id }) });
  };

  const counts = { image: 0, question_audio: 0, video: 0, all: visibleFiles?.length || 0 };
  let totalSize = 0;
  for (const file of files || []) {
    totalSize += file.size;
  }
  for (const file of visibleFiles || []) counts[file.purpose] += 1;
  const currentCollection = COLLECTIONS.find(({ id }) => id === collection);

  return (
    <>
    <section aria-labelledby="file-manager-heading" {...handlers} className="relative space-y-4 sm:space-y-5">
      <header className="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#10273a] via-[#123447] to-[#12594f] px-5 py-6 text-white shadow-sm sm:px-7 sm:py-7">
        <div aria-hidden="true" className="pointer-events-none absolute -top-36 right-6 size-80 rounded-full border border-white/12 shadow-[0_0_0_28px_#ffffff09,0_0_0_56px_#ffffff08]" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="hidden size-12 shrink-0 place-items-center rounded-xl border border-teal-200/20 bg-teal-200/10 text-teal-100 min-[420px]:grid">
              <FolderOpen aria-hidden="true" className="size-6" />
            </div>
            <div className="min-w-0">
              <h1 id="file-manager-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">{advanced ? 'Advanced File Manager' : 'File Manager'}</h1>
              <p className="mt-1 text-sm text-teal-50/85">
                <LoadingNumber loading={loading && !files} value={files?.length} /> {files?.length === 1 ? 'file' : 'files'} ·{' '}
                <LoadingNumber loading={loading && !files} value={files ? formatMediaSize(totalSize) : null} className="w-[6ch]" />
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={advanced ? '?view=file-manager' : '?view=file-manager&mode=advanced'}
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

      {folder && <StorageFolders folder={folder} onOpen={openFolder} refreshedAt={refreshedAt} loading={loading} />}

      <div role="group" aria-label="File collections" className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {COLLECTIONS.map(({ id, label, Icon, accent }) => (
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
                <LoadingNumber loading={loading && !files} value={files ? counts[id] : null} /> {counts[id] === 1 ? 'file' : 'files'}
              </span>
            </span>
          </button>
        ))}
      </div>

      <FileExplorer
        files={visibleFiles}
        collection={currentCollection}
        darkMode={darkMode}
        error={error}
        loading={loading}
        onRefresh={refresh}
        onUpload={openUpload}
        onPreview={setPreviewFile}
        onQuestionUsage={setAttachmentFile}
        onDelete={setDeleteFile}
        folderEmptyMessage={folder?.parent && (folder.children.length && !folder.files.length
          ? 'Open a subfolder to see its files.'
          : 'No files in this folder.')}
      />
      <p className="text-xs text-slate-500 dark:text-zinc-400">Drag images, audio, or videos onto File Manager to upload them.</p>
      {dragging && <FileDropOverlay label="Drop files to upload" />}
    </section>

      {uploadOpen && (
        <FileManagerDialog title="Upload files" onClose={() => setUploadOpen(false)} busy={Boolean(progress)} onDropFiles={uploadFiles} dropLabel="Drop files to upload">
          <MediaUpload progress={progress} summary={summary} uploadFiles={uploadFiles} />
        </FileManagerDialog>
      )}
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {attachmentFile && <QuestionAttachmentsDialog file={attachmentFile} onClose={() => setAttachmentFile(null)} />}
      {deleteFile && <MediaDeletionDialog file={deleteFile} onClose={() => setDeleteFile(null)} onDeleted={removeFile} onRefresh={refresh} />}
    </>
  );
}
