import { lazy, Suspense, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import FileManagerDialog from './FileManagerDialog';
import { FilePreview } from './FileDetails';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { MEDIA_TYPES } from './fileManagerMedia';
import useFileManagerMedia from './useFileManagerMedia';

const FileExplorer = lazy(() => import('./FileExplorer'));

export default function FileManagerPicker({ purpose, darkMode, onClose, onSelect, onUpload, uploading, uploadError }) {
  const inputRef = useRef(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const { files, error, loading, refresh } = useFileManagerMedia(purpose);
  const { label, accept } = MEDIA_TYPES[purpose];
  const type = label.toLowerCase();

  return (
    <>
      <FileManagerDialog title={`Choose ${type} from File Manager`} onClose={onClose} wide>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600 dark:text-zinc-300">Select a file, then click Use {type}.</p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 focus-within:ring-2 focus-within:ring-teal-400 has-disabled:cursor-wait has-disabled:opacity-60">
            <Upload aria-hidden="true" className="size-4" />
            {uploading ? 'Uploading…' : `Upload ${type}`}
            <input
              ref={inputRef}
              type="file"
              aria-label={`Upload ${type}`}
              accept={accept}
              disabled={uploading}
              onChange={onUpload}
              className="sr-only"
            />
          </label>
        </div>
        {uploadError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{uploadError}</p>}
        <Suspense fallback={<p role="status" className="text-sm">Loading File Manager…</p>}>
          <FileExplorer
            files={files}
            collection={{ id: purpose, label: `${label} files` }}
            error={error}
            loading={loading}
            darkMode={darkMode}
            onRefresh={refresh}
            onUpload={() => inputRef.current?.click()}
            onPreview={setPreviewFile}
            onQuestionUsage={setAttachmentFile}
            selection={{
              label: `Use ${type}`,
              disabled: uploading,
              onChoose: (file) => onSelect({ id: file.assetId, fileUrl: file.url }),
            }}
          />
        </Suspense>
      </FileManagerDialog>
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {attachmentFile && <QuestionAttachmentsDialog file={attachmentFile} onClose={() => setAttachmentFile(null)} />}
    </>
  );
}
