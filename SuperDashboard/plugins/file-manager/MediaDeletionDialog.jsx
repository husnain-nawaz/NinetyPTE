import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { notify } from '../../../frontend/src/notifications';
import { deleteManagedMedia } from '../../services/superAdminApi';
import FileManagerDialog from './FileManagerDialog';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';

export default function MediaDeletionDialog({ file, onClose, onDeleted, onRefresh, onOpenQuestion }) {
  const [attachments, setAttachments] = useState(file.questionAttachments);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const deleteFile = async () => {
    setDeleting(true);
    setError('');
    try {
      await deleteManagedMedia(file.assetId);
      notify.deleted(`Deleted ${file.name}.`, { recordAdmin: true, section: 'File Manager' });
      onDeleted(file.assetId);
      onClose();
    } catch (failure) {
      if (failure.status === 409 && failure.details?.questionAttachments?.length) {
        setAttachments(failure.details.questionAttachments);
      } else if (failure.status === 404) {
        onDeleted(file.assetId);
        onClose();
      } else {
        setError(failure.message || 'The file could not be deleted.');
      }
    } finally {
      setDeleting(false);
    }
  };

  if (attachments?.length) {
    return (
      <QuestionAttachmentsDialog
        file={{ ...file, questionAttachments: attachments }}
        deletionBlocked
        onOpenQuestion={onOpenQuestion}
        onClose={() => { onClose(); onRefresh(); }}
      />
    );
  }

  return (
    <FileManagerDialog title="Delete media file?" onClose={onClose} busy={deleting}>
      <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-950 dark:border-rose-900 dark:bg-rose-950/45 dark:text-rose-100">
        <Trash2 aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 text-sm">
          <p className="break-all font-bold">{file.name}</p>
          <p className="mt-1">This permanently deletes the file. Are you sure?</p>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" autoFocus disabled={deleting} onClick={onClose} className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800">
          Cancel
        </button>
        <button type="button" disabled={deleting} onClick={deleteFile} className="cursor-pointer rounded-lg bg-rose-700 px-3 py-2 text-sm font-bold text-white hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60">
          {deleting ? 'Deleting…' : 'Yes, delete file'}
        </button>
      </div>
    </FileManagerDialog>
  );
}
