import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { hasDashboardPermission } from '../../../backend/shared/dashboardPermissions.js';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { FilePreview } from './FileDetails';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import MediaDeletionDialog from './MediaDeletionDialog';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { fetchFileManagerDetails, fetchFileManagerSummary } from './fileManagerMedia';
import useFileManagerPage from './useFileManagerPage';

const FileExplorer = lazy(() => import('./FileExplorer'));

export default function FileManagerBrowser({
  collection, scope, darkMode, onUpload, onOpenQuestion, selection, canDelete: allowDelete, children,
  fillHeight = false, showSummary = false, allowBulkDownload = false, advanced = false, folderId, activeFolder, onRefresh, refreshVersion = 0,
}) {
  const user = useStoredAuthUser();
  const canDelete = hasDashboardPermission(user, 'file-manager.delete') && allowDelete !== false;
  const canReadUsage = hasDashboardPermission(user, 'questions') || hasDashboardPermission(user, 'file-manager');
  const [previewFile, setPreviewFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [deleteFile, setDeleteFile] = useState(null);
  const [summaryResult, setSummaryResult] = useState(null);
  const folder = advanced && folderId !== '/' ? folderId : undefined;
  const purpose = collection.id === 'all' ? undefined : collection.id;
  const page = useFileManagerPage({ purpose, folder, uploadScope: scope, canReadUsage, refreshVersion });
  const { hasLoadedPage, revision } = page;
  const summaryKey = `${revision}:${refreshVersion}`;
  const refresh = () => {
    page.refresh();
    onRefresh?.();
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
        collection={collection}
        page={{ ...page, refresh }}
        className={explorerClassName}
        darkMode={darkMode}
        loadFileDetails={canReadUsage || advanced ? loadDetails : undefined}
        showQuestionUsage={canReadUsage}
        onUpload={onUpload}
        onPreview={setPreviewFile}
        onQuestionUsage={setAttachmentFile}
        onDelete={canDelete ? setDeleteFile : undefined}
        selection={selection}
        allowBulkDownload={allowBulkDownload && !selection}
        folderEmptyMessage={activeFolder?.parent && (activeFolder.children.length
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
      {canDelete && deleteFile && <MediaDeletionDialog file={deleteFile} onClose={() => setDeleteFile(null)} onDeleted={refresh} onRefresh={refresh} onOpenQuestion={onOpenQuestion} />}
    </>
  );
}
