import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { hasDashboardPermission } from '../../../backend/shared/dashboardPermissions.js';
import { JOB_RESUME_FOLDER } from '../../../backend/shared/jobListings.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { isSuperAdmin } from '../../../frontend/src/utils/auth';
import { updateMediaRecycleBin } from '../../services/apexPanelApi';
import { FilePreview } from './FileDetails';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import JobDataDeletionDialog from './JobDataDeletionDialog';
import MediaDeletionDialog from './MediaDeletionDialog';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { fetchFileManagerDetails, fetchFileManagerSummary } from './fileManagerMedia';
import useFileManagerPage from './useFileManagerPage';

const FileExplorer = lazy(() => import('./FileExplorer'));

export default function FileManagerBrowser({
  collection, scope, darkMode, onUpload, onOpenQuestion, selection, canDelete: allowDelete, children,
  fillHeight = false, showSummary = false, allowBulkDownload = false, advanced = false, folderId, activeFolder, onRefresh, refreshVersion = 0,
  recycled = false,
}) {
  const user = useStoredAuthUser();
  const jobResumes = advanced && folderId === JOB_RESUME_FOLDER;
  const canDelete = !jobResumes && hasDashboardPermission(user, 'file-manager.delete') && allowDelete !== false;
  const canDeleteJobData = jobResumes && !selection && isSuperAdmin(user) && allowDelete !== false;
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
  const binPage = useFileManagerPage({ recycled: true, enabled: recycled, refreshVersion });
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
  const confirmRecycleAction = async () => {
    if (!canDelete || !recycleAction || recycleBusy) return;
    setRecycleBusy(true);
    setRecycleNotice(null);
    try {
      await updateMediaRecycleBin({ id: recycleAction.file.assetId, restore: restoring });
      setRecycleNotice({ text: restoring ? 'File restored to File Manager.' : 'File permanently deleted.' });
      refreshAfterChange();
    } catch (error) {
      setRecycleNotice({ error: true, text: error.message || 'Could not update the Recycle Bin.' });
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
        onDelete={canDeleteJobData ? setDeleteFile : !canDelete ? undefined : recycled
          ? (file) => setRecycleAction({ file, restore: false }) : setDeleteFile}
        onRestore={recycled && canDelete ? (file) => setRecycleAction({ file, restore: true }) : undefined}
        selection={selection}
        allowBulkDownload={allowBulkDownload && !selection && !recycled}
        recycled={recycled}
        notice={recycled ? recycleNotice : null}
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
        native open={canDelete && Boolean(recycleAction)} darkMode={darkMode} primary={restoring}
        title={restoring ? 'Restore file?' : 'Permanently delete file?'}
        message={restoring ? 'Return this file to File Manager?' : 'Delete this file from storage? Existing links to the file will stop working.'}
        itemLabel={recycleAction?.file.name} confirmLabel={restoring ? 'Restore file' : 'Delete permanently'}
        confirmIcon={restoring ? RotateCcw : Trash2} busyLabel={restoring ? 'Restoring…' : 'Deleting…'}
        busy={recycleBusy} onCancel={() => setRecycleAction(null)} onConfirm={confirmRecycleAction}
      />
    </>
  );
}
