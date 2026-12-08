import { useEffect, useState } from 'react';
import { AudioLines, Film, FolderOpen, Image, LayoutGrid, Upload } from 'lucide-react';
import { LibraryUpload } from '../MediaLibrary';
import FileExplorer from './FileExplorer';
import FileManagerDialog from './FileManagerDialog';
import { FilePreview } from './FileDetails';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { fetchFileManagerMedia, formatMediaSize } from './fileManagerMedia';

const COLLECTIONS = [
  { id: 'all', label: 'All files', Icon: LayoutGrid, accent: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300' },
  { id: 'image', label: 'Images', Icon: Image, accent: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' },
  { id: 'question_audio', label: 'Audio', Icon: AudioLines, accent: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  { id: 'video', label: 'Videos', Icon: Film, accent: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
];

export default function FileManagerPanel({ darkMode }) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [collection, setCollection] = useState('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);

  useEffect(() => {
    const request = new AbortController();
    fetchFileManagerMedia(request.signal).then((data) => {
      if (!request.signal.aborted) setFiles(data);
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message || 'Could not load library files.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [revision]);

  const refresh = () => {
    setError('');
    setLoading(true);
    setRevision((previous) => previous + 1);
  };

  const counts = { image: 0, question_audio: 0, video: 0, all: files?.length || 0 };
  let totalSize = 0;
  for (const file of files || []) {
    counts[file.purpose] += 1;
    totalSize += file.size;
  }
  const currentCollection = COLLECTIONS.find(({ id }) => id === collection);

  return (
    <section aria-labelledby="file-manager-heading" className="space-y-4 sm:space-y-5">
      <header className="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#10273a] via-[#123447] to-[#12594f] px-5 py-6 text-white shadow-sm sm:px-7 sm:py-7">
        <div aria-hidden="true" className="pointer-events-none absolute -top-36 right-6 size-80 rounded-full border border-white/12 shadow-[0_0_0_28px_#ffffff09,0_0_0_56px_#ffffff08]" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="hidden size-12 shrink-0 place-items-center rounded-xl border border-teal-200/20 bg-teal-200/10 text-teal-100 min-[420px]:grid">
              <FolderOpen aria-hidden="true" className="size-6" />
            </div>
            <div className="min-w-0">
              <h1 id="file-manager-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">File Manager</h1>
              <p className="mt-1 text-sm text-teal-50/85">
                {files ? `${files.length} ${files.length === 1 ? 'file' : 'files'} · ${formatMediaSize(totalSize)} in your Media Library` : 'Your images, audio, and video from the Media Library'}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => setUploadOpen(true)} className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#b5f5df] px-4 py-2.5 text-sm font-bold text-[#113d32] shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-200">
            <Upload aria-hidden="true" className="size-4" />
            Upload files
          </button>
        </div>
      </header>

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
              <span className="block truncate text-xs text-slate-500 dark:text-zinc-400">{files ? `${counts[id]} ${counts[id] === 1 ? 'file' : 'files'}` : '—'}</span>
            </span>
          </button>
        ))}
      </div>

      <FileExplorer
        files={files}
        collection={currentCollection}
        darkMode={darkMode}
        error={error}
        loading={loading}
        onRefresh={refresh}
        onUpload={() => setUploadOpen(true)}
        onPreview={setPreviewFile}
        onQuestionUsage={setAttachmentFile}
      />

      {uploadOpen && (
        <FileManagerDialog title="Upload files" onClose={() => setUploadOpen(false)}>
          <LibraryUpload onComplete={refresh} />
        </FileManagerDialog>
      )}
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {attachmentFile && <QuestionAttachmentsDialog file={attachmentFile} onClose={() => setAttachmentFile(null)} />}
    </section>
  );
}
