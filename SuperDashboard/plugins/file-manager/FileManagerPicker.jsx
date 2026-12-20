import { lazy, Suspense, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { hasDashboardPermission } from '../../../backend/shared/dashboardPermissions.js';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import FileManagerDialog from './FileManagerDialog';
import { FilePreview } from './FileDetails';
import MediaDeletionDialog from './MediaDeletionDialog';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { fetchFileQuestionUsage, MEDIA_TYPES } from './fileManagerMedia';
import useFileManagerPage from './useFileManagerPage';

const FileExplorer = lazy(() => import('./FileExplorer'));

export default function FileManagerPicker({ purpose, darkMode, onClose, onSelect, onUpload, uploading, uploadError }) {
  const user = useStoredAuthUser();
  const canDelete = hasDashboardPermission(user, 'file-manager.delete');
  const canReadUsage = hasDashboardPermission(user, 'questions') || hasDashboardPermission(user, 'file-manager');
  const inputRef = useRef(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [deleteFile, setDeleteFile] = useState(null);
  const [dropError, setDropError] = useState('');
  const page = useFileManagerPage(purpose, canReadUsage);
  const { label, accept } = MEDIA_TYPES[purpose];
  const type = label.toLowerCase();
  const uploadFiles = (files) => {
    if (files.length !== 1) {
      setDropError(`Drop one ${type} file at a time.`);
      return;
    }
    setDropError('');
    onUpload(files[0]);
  };

  return (
    <>
      <FileManagerDialog title={`Choose ${type} from File Manager`} onClose={onClose} wide fillHeight busy={uploading} onDropFiles={uploadFiles} dropLabel="Drop a file to upload and use it">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600 dark:text-zinc-300">Select a file and click Use {type}, or drop a file to upload and use it.</p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 focus-within:ring-2 focus-within:ring-teal-400 has-disabled:cursor-wait has-disabled:opacity-60">
            <Upload aria-hidden="true" className="size-4" />
            {uploading ? 'Uploading…' : `Upload ${type}`}
            <input
              ref={inputRef}
              type="file"
              aria-label={`Upload ${type}`}
              accept={accept}
              disabled={uploading}
              onChange={(event) => {
                const input = event.currentTarget;
                const files = Array.from(input.files);
                input.value = '';
                if (files.length) uploadFiles(files);
              }}
              className="sr-only"
            />
          </label>
        </div>
        {(dropError || uploadError) && <p role="alert" className="shrink-0 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{dropError || uploadError}</p>}
        <Suspense fallback={<div className="media-picker-explorer min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800"><FileExplorerSkeleton /></div>}>
          <FileExplorer
            files={page.files}
            collection={{ id: purpose, label: `${label} files` }}
            error={page.error}
            loading={page.loading}
            pagination={page}
            showQuestionUsage={canReadUsage}
            loadQuestionUsage={canReadUsage ? fetchFileQuestionUsage : undefined}
            darkMode={darkMode}
            onRefresh={page.refresh}
            onUpload={() => inputRef.current?.click()}
            onPreview={setPreviewFile}
            onQuestionUsage={setAttachmentFile}
            onDelete={canDelete ? setDeleteFile : undefined}
            selection={{
              label: `Use ${type}`,
              disabled: uploading,
              onChoose: (file) => onSelect({ id: file.assetId, fileUrl: file.url }),
            }}
          />
        </Suspense>
      </FileManagerDialog>
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {attachmentFile && <QuestionAttachmentsDialog file={attachmentFile} onClose={() => setAttachmentFile(null)} onOpenQuestion={onClose} />}
      {canDelete && deleteFile && <MediaDeletionDialog file={deleteFile} onClose={() => setDeleteFile(null)} onDeleted={page.refresh} onRefresh={page.refresh} onOpenQuestion={onClose} />}
    </>
  );
}
