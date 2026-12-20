import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { hasDashboardPermission } from '../../../backend/shared/dashboardPermissions.js';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { FilePreview } from './FileDetails';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import MediaDeletionDialog from './MediaDeletionDialog';
import QuestionAttachmentsDialog from './QuestionAttachmentsDialog';
import { fetchFileManagerDetails, fetchFileManagerStorageFolders, fetchFileManagerSummary } from './fileManagerMedia';
import { buildStorageTree } from './fileManagerStorage';
import useFileManagerPage from './useFileManagerPage';

const FileExplorer = lazy(() => import('./FileExplorer'));

export default function FileManagerBrowser({
  collection, darkMode, onUpload, onOpenQuestion, selection, canDelete: allowDelete, children,
  fillHeight = false, showSummary = false, advanced = false, folderId, refreshVersion = 0,
}) {
  const user = useStoredAuthUser();
  const canDelete = hasDashboardPermission(user, 'file-manager.delete') && allowDelete !== false;
  const canReadUsage = hasDashboardPermission(user, 'questions') || hasDashboardPermission(user, 'file-manager');
  const [previewFile, setPreviewFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [deleteFile, setDeleteFile] = useState(null);
  const [summary, setSummary] = useState(null);
  const [storage, setStorage] = useState(null);
  const [storageError, setStorageError] = useState('');
  const folder = advanced && folderId !== '/' ? folderId : undefined;
  const purpose = collection.id === 'all' ? undefined : collection.id;
  const page = useFileManagerPage({ purpose, folder, canReadUsage, refreshVersion });
  const { hasLoadedPage, revision, refresh } = page;

  useEffect(() => {
    if (!showSummary || !hasLoadedPage) return;
    const request = new AbortController();
    fetchFileManagerSummary(request.signal).then((data) => {
      if (!request.signal.aborted) setSummary(data);
    }).catch(() => {});
    return () => request.abort();
  }, [showSummary, hasLoadedPage, revision, refreshVersion]);

  useEffect(() => {
    if (!advanced || !hasLoadedPage) return;
    const request = new AbortController();
    let loading = false;
    const load = async (refreshStorage) => {
      if (loading || request.signal.aborted) return;
      loading = true;
      try {
        const data = await fetchFileManagerStorageFolders({ signal: request.signal, refreshStorage });
        if (!request.signal.aborted) {
          setStorage({ tree: buildStorageTree(data.folders), checkedAt: new Date(data.checkedAt) });
          setStorageError('');
        }
      } catch (error) {
        if (!request.signal.aborted) setStorageError(error.message || 'Storage folders are unavailable.');
      } finally {
        loading = false;
      }
    };
    load(Boolean(revision || refreshVersion));
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, 60_000);
    return () => { request.abort(); window.clearInterval(timer); };
  }, [advanced, hasLoadedPage, revision, refreshVersion]);

  const loadDetails = useCallback((options) => fetchFileManagerDetails({
    ...options, includeQuestionUsage: canReadUsage, includeStorage: advanced,
  }), [canReadUsage, advanced]);
  const activeFolder = advanced ? storage?.tree.get(folderId) || storage?.tree.get('/') : null;
  const explorerClassName = `media-picker-explorer flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${fillHeight ? 'flex-1' : 'h-[clamp(29rem,65dvh,44rem)]'}`;
  const explorer = (
    <Suspense fallback={<div className={explorerClassName}><FileExplorerSkeleton /></div>}>
      <FileExplorer
        collection={collection}
        page={page}
        className={explorerClassName}
        darkMode={darkMode}
        loadFileDetails={canReadUsage || advanced ? loadDetails : undefined}
        showQuestionUsage={canReadUsage}
        onUpload={onUpload}
        onPreview={setPreviewFile}
        onQuestionUsage={setAttachmentFile}
        onDelete={canDelete ? setDeleteFile : undefined}
        selection={selection}
        folderEmptyMessage={activeFolder?.parent && (activeFolder.children.length
          ? 'Open a subfolder to see its files.' : 'No files in this folder.')}
      />
    </Suspense>
  );

  return (
    <>
      {children({ explorer, summary, activeFolder, storageError: advanced ? storageError : '', checkedAt: storage?.checkedAt, refresh })}
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {attachmentFile && <QuestionAttachmentsDialog file={attachmentFile} onClose={() => setAttachmentFile(null)} onOpenQuestion={onOpenQuestion} />}
      {canDelete && deleteFile && <MediaDeletionDialog file={deleteFile} onClose={() => setDeleteFile(null)} onDeleted={refresh} onRefresh={refresh} onOpenQuestion={onOpenQuestion} />}
    </>
  );
}
