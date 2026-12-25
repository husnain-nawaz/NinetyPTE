import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { hasDashboardPermission } from '../../../backend/shared/dashboardPermissions.js';
import { JOB_RESUME_FOLDER } from '../../../backend/shared/jobListings.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { isSuperAdmin } from '../../../frontend/src/utils/auth';
import JobNotificationReason from '../../components/jobs/JobNotificationReason';
import { updateMediaRecycleBin } from '../../services/apexPanelApi';
import { FilePreview } from './FileDetails';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import JobDataDeletionDialog from './JobDataDeletionDialog';
import MediaDeletionDialog from './MediaDeletionDialog';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { fetchFileManagerDetails, fetchFileManagerSummary, updateJobCvRecycleBin } from './fileManagerMedia';
import useFileManagerPage from './useFileManagerPage';

const FileExplorer = lazy(() => import('./FileExplorer'));
const recyclePrompts = {
  file: {
    restore: { title: 'Restore file?', message: 'Return this file to File Manager?', label: 'Restore file', success: 'File restored to File Manager.' },
    delete: { title: 'Permanently delete file?', message: 'Delete this file from storage? Existing links to the file will stop working.',
      label: 'Delete permanently', success: 'File permanently deleted.' },
  },
  application: {
    restore: { title: 'Restore application?', message: 'Return this application, its CV files, and recruitment updates to Jobs and Applied Users?',
      label: 'Restore application', success: 'Application restored to Jobs.' },
    delete: { title: 'Permanently delete application?', message: 'This permanently deletes the application, its CV files, and recruitment updates.',
      label: 'Delete permanently', success: 'Application data permanently deleted.' },
  },
};

export default function FileManagerBrowser({
  collection, scope, darkMode, onUpload, onOpenQuestion, selection, canDelete: allowDelete, children,
  fillHeight = false, showSummary = false, allowBulkDownload = false, advanced = false, folderId, activeFolder, onRefresh, refreshVersion = 0,
  recycled = false,
}) {
  const user = useStoredAuthUser();
  const jobResumes = advanced && folderId === JOB_RESUME_FOLDER;
  const canDelete = !jobResumes && hasDashboardPermission(user, 'file-manager.delete') && allowDelete !== false;
  const canDeleteJobData = jobResumes && !selection && isSuperAdmin(user) && allowDelete !== false;
  const canManageRecycleBin = canDelete || canDeleteJobData;
  const canReadUsage = !jobResumes && (hasDashboardPermission(user, 'questions') || hasDashboardPermission(user, 'file-manager'));
  const [previewFile, setPreviewFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [deleteFile, setDeleteFile] = useState(null);
  const [summaryResult, setSummaryResult] = useState(null);
  const [recycleAction, setRecycleAction] = useState(null);
  const [recycleBusy, setRecycleBusy] = useState(false);
  const [recycleNotice, setRecycleNotice] = useState(null);
  const folder = advanced && folderId !== '/' ? folderId : undefined;
  const purpose = collection.id === 'all' ? undefined : collection.id;
  const filesPage = useFileManagerPage({
    purpose, folder, uploadScope: scope, canReadUsage, includeTrackUsage: showSummary && canReadUsage,
    refreshVersion, enabled: !recycled,
  });
  const binPage = useFileManagerPage({ folder: jobResumes ? JOB_RESUME_FOLDER : undefined, recycled: true, enabled: recycled, refreshVersion });
  const page = recycled ? binPage : filesPage;
  const { hasLoadedPage, revision } = filesPage;
  const summaryKey = `${revision}:${refreshVersion}`;
  const refresh = () => {
    page.refresh();
    onRefresh?.();
  };
  const refreshAfterChange = () => {
    filesPage.refresh();
    binPage.refresh();
    onRefresh?.();
  };

  const restoring = recycleAction?.restore;
  const jobDataAction = Boolean(recycleAction?.file.resume);
  const recyclePrompt = recyclePrompts[jobDataAction ? 'application' : 'file'][restoring ? 'restore' : 'delete'];
  const openRecycleAction = (file, restore) => setRecycleAction({ file, restore, reason: '' });
  const deleteAction = canManageRecycleBin ? recycled ? (file) => openRecycleAction(file, false) : setDeleteFile : undefined;
  const confirmRecycleAction = async () => {
    if (!recycled || !canManageRecycleBin || !recycleAction || recycleBusy) return;
    setRecycleBusy(true);
    setRecycleNotice(null);
    try {
      if (jobDataAction) {
        await updateJobCvRecycleBin({ recycleId: recycleAction.file.resume.recycleId, restore: restoring, reason: recycleAction.reason });
      } else {
        await updateMediaRecycleBin({ id: recycleAction.file.assetId, restore: restoring });
      }
      setRecycleNotice({ jobResumes, text: recyclePrompt.success });
      refreshAfterChange();
    } catch (error) {
      setRecycleNotice({ jobResumes, error: true, text: error.message || 'Could not update the Recycle Bin.' });
      binPage.refresh();
    } finally {
      setRecycleAction(null);
      setRecycleBusy(false);
    }
  };

  useEffect(() => {
    if (!showSummary || !hasLoadedPage) return;
    const request = new AbortController();
    fetchFileManagerSummary(request.signal).then((data) => {
      if (!request.signal.aborted) setSummaryResult({ key: summaryKey, data });
    }).catch(() => {
      if (!request.signal.aborted) setSummaryResult((previous) => ({ key: summaryKey, data: previous?.data }));
    });
    return () => request.abort();
  }, [showSummary, hasLoadedPage, summaryKey]);

  const loadDetails = useCallback((options) => fetchFileManagerDetails({
    ...options, includeQuestionUsage: canReadUsage, includeStorage: advanced,
  }), [canReadUsage, advanced]);
  const explorerClassName = `media-picker-explorer flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${fillHeight ? 'flex-1' : 'h-[clamp(29rem,65dvh,44rem)]'}`;
  const explorer = (
    <Suspense fallback={<div className={explorerClassName}><FileExplorerSkeleton /></div>}>
      <FileExplorer
        collection={recycled ? { label: 'Recycle Bin' } : collection}
        page={{ ...page, refresh }}
        className={explorerClassName}
        darkMode={darkMode}
        loadFileDetails={!recycled && !jobResumes && (canReadUsage || advanced) ? loadDetails : undefined}
        showQuestionUsage={!recycled && canReadUsage}
        onUpload={recycled ? undefined : onUpload}
        onPreview={setPreviewFile}
        onQuestionUsage={setAttachmentFile}
        onDelete={deleteAction}
        onRestore={recycled && canManageRecycleBin ? (file) => openRecycleAction(file, true) : undefined}
        selection={selection}
        allowBulkDownload={allowBulkDownload && !selection && !recycled}
        recycled={recycled}
        notice={recycled && recycleNotice?.jobResumes === jobResumes ? recycleNotice : null}
        folderEmptyMessage={recycled ? 'The Recycle Bin is empty.' : activeFolder?.parent && (activeFolder.children.length
          ? 'Open a subfolder to see its files.' : 'No files in this folder.')}
      />
    </Suspense>
  );

  return (
    <>
      {children({
        explorer,
        summary: summaryResult?.data,
        summaryLoading: showSummary && !summaryResult?.data && summaryResult?.key !== summaryKey,
      })}
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {attachmentFile && <QuestionAttachmentsDialog file={attachmentFile} onClose={() => setAttachmentFile(null)} onOpenQuestion={onOpenQuestion} />}
      {canDelete && deleteFile && !deleteFile.resume && <MediaDeletionDialog file={deleteFile} onClose={() => setDeleteFile(null)} onDeleted={refreshAfterChange} onRefresh={refresh} onOpenQuestion={onOpenQuestion} />}
      {canDeleteJobData && deleteFile?.resume && <JobDataDeletionDialog file={deleteFile} darkMode={darkMode} onClose={() => setDeleteFile(null)}
        onDeleted={refreshAfterChange} onRefresh={refresh} />}
      <ConfirmDeleteModal
        native open={recycled && canManageRecycleBin && Boolean(recycleAction)} darkMode={darkMode} primary={restoring}
        title={recyclePrompt.title} message={recyclePrompt.message}
        itemLabel={recycleAction?.file.name} confirmLabel={recyclePrompt.label}
        confirmIcon={restoring ? RotateCcw : Trash2} busyLabel={restoring ? 'Restoring…' : 'Deleting…'}
        busy={recycleBusy} onCancel={() => setRecycleAction(null)} onConfirm={confirmRecycleAction}
      >
        {jobDataAction && <JobNotificationReason value={recycleAction.reason} disabled={recycleBusy}
          onChange={(reason) => setRecycleAction((current) => ({ ...current, reason }))} />}
      </ConfirmDeleteModal>
    </>
  );
}
