import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FolderOpen, Grid2X2, Link2, List, RefreshCw, Search, X } from 'lucide-react';
import { Filemanager, Willow, WillowDark, getMenuOptions } from '@svar-ui/react-filemanager';
import '@svar-ui/react-filemanager/all.css';
import { LoadingNumber } from '../../../frontend/src/components/common/LoadingSkeleton';
import { TablePagination } from '../../components/PaginatedTable';
import BulkFileDownload from './BulkFileDownload';
import FileCardPreview from './FileCardPreview';
import FileDetails from './FileDetails';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import { downloadMedia, fileTrackLabel, JOB_CV_STATUSES, RECYCLED_JOB_CV } from './fileManagerMedia';
import useFileManagerItems from './useFileManagerItems';
import { FILE_PAGE_SIZES } from './useFileManagerPage';

const VIEWS = [
  { id: 'cards', label: 'Grid view', Icon: Grid2X2 },
  { id: 'table', label: 'List view', Icon: List },
];
const SORTS = {
  newest: { label: 'Newest first', key: 'date', order: 'desc' },
  oldest: { label: 'Oldest first', key: 'date', order: 'asc' },
  name: { label: 'Name A–Z', key: 'name', order: 'asc' },
  reverseName: { label: 'Name Z–A', key: 'name', order: 'desc' },
  largest: { label: 'Largest first', key: 'size', order: 'desc' },
  smallest: { label: 'Smallest first', key: 'size', order: 'asc' },
};
const USAGE_FILTERS = [
  { id: 'all', label: 'All files', dot: 'bg-slate-400' },
  { id: 'attached', label: 'Attached', dot: 'bg-emerald-500' },
  { id: 'unattached', label: 'Not attached', dot: 'bg-amber-500' },
];

function fileMenuOptions(mode) {
  return getMenuOptions(mode || 'file').filter((option) => option.id === 'download');
}

const noBuiltInPreview = () => null;

export default function FileExplorer({
  page, collection, darkMode, className, onUpload, onPreview, onQuestionUsage, onDelete, onRestore,
  selection, allowBulkDownload, folderEmptyMessage, loadFileDetails, showQuestionUsage, recycled, notice,
}) {
  const apiRef = useRef(null);
  const filesRef = useRef(null);
  const [mode, setMode] = useState('cards');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const bulkMode = allowBulkDownload && bulkOpen;
  const Theme = darkMode ? WillowDark : Willow;
  const { files, data, loading, error, filters: { query, sort, usage: usageFilter } } = page;
  const changeFilters = (change) => {
    setSelectedFile(null);
    page.onFilterChange(change);
  };
  const hasFilters = Boolean(query.trim()) || usageFilter !== 'all';
  const matching = files || [];
  const total = data?.total;
  const counts = page.counts ?? { [usageFilter]: total };
  const selected = selectedFile?.recycled === recycled && matching.find((file) => file.assetId === selectedFile?.id);
  const hasFiles = matching.length > 0;
  const fileBadges = new Map(matching.flatMap((file) => {
    const status = file.resume?.recycleId ? RECYCLED_JOB_CV : JOB_CV_STATUSES[file.resume?.jobStatus];
    if (status) return [[`:${file.id}`, { ...status, context: file.resume.recycleId ? 'Application location' : 'Job status' }]];
    const label = fileTrackLabel(file.trackUsage);
    return label ? [[`:${file.id}`, { label, tone: 'text-[var(--media-accent)]', linked: file.trackUsage.tracks.length === 2 }]] : [];
  }));
  const filesByItem = new Map(matching.map((file) => [`:${file.id}`, file]));
  const targets = useFileManagerItems(filesRef, Boolean(mode === 'cards' || bulkMode || fileBadges.size));

  useLayoutEffect(() => {
    filesRef.current.scrollTop = 0;
  }, [loading, mode, recycled]);

  const connectPreview = useCallback((api) => {
    api.intercept('show-preview', ({ mode: open }) => {
      const { panels, activePanel } = api.getState();
      const file = api.getFile(panels[activePanel].selected.at(-1));
      if (open && file?.url && !file.purging) onPreview(file);
      return false;
    });
  }, [onPreview]);

  useEffect(() => {
    if (!hasFiles) return;
    const { key, order } = SORTS[sort];
    apiRef.current?.exec('sort-files', { key, order });
  }, [sort, hasFiles, darkMode, mode, recycled]);

  useEffect(() => {
    const api = apiRef.current;
    if (!bulkMode || !api) return;
    const tag = 'file-manager-bulk-selection';
    api.intercept('select-file', () => false, { tag });
    return () => api.detach(tag);
  }, [bulkMode, darkMode, hasFiles]);

  const syncSort = ({ key, order }) => {
    const match = Object.entries(SORTS).find(([, option]) => option.key === key && option.order === order);
    if (match && sort !== match[0]) changeFilters({ sort: match[0] });
  };

  const selectFile = () => {
    const api = apiRef.current;
    const current = api?.getState();
    const path = current?.panels[current.activePanel]?.selected.at(-1);
    setSelectedFile(path ? { id: api.getFile(path)?.assetId, recycled } : null);
  };

  const handleFileAction = ({ id }, action) => {
    const file = matching.find((item) => item.id === id);
    if (file && !file.purging) action(file);
  };

  return (
    <section aria-label="Media explorer" aria-busy={loading} className={className}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-zinc-800 sm:px-5">
        <div className="min-w-32">
          <h2 className="text-base font-extrabold">{collection.label}</h2>
          <p className="min-h-4 text-xs text-slate-500 dark:text-zinc-400">
            <LoadingNumber loading={loading && total == null} value={total == null ? null : `${total} ${total === 1 ? 'file' : 'files'}`}
              fallback="Count unavailable" className="w-12 max-w-full" />
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-[9rem] flex-1 sm:w-48">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500 dark:text-zinc-400" />
            <input
              aria-label="Search files"
              placeholder="Search files"
              value={query}
              onChange={(event) => changeFilters({ query: event.target.value })}
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:focus:border-teal-400"
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => changeFilters({ query: '' })} className="absolute inset-y-0 right-0 grid w-8 cursor-pointer place-items-center text-slate-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-300">
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
          <select aria-label="Sort files" value={sort} onChange={(event) => changeFilters({ sort: event.target.value })} className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
            {Object.entries(SORTS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <div role="group" aria-label="File view" className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-950">
            {VIEWS.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-pressed={mode === id} aria-label={label} title={label} onClick={() => setMode(id)} className="grid size-8 cursor-pointer place-items-center rounded-md text-slate-500 hover:text-teal-700 aria-pressed:bg-teal-100 aria-pressed:text-teal-800 dark:text-zinc-400 dark:hover:text-teal-300 dark:aria-pressed:bg-teal-950 dark:aria-pressed:text-teal-200">
                <Icon aria-hidden="true" className="size-4" />
              </button>
            ))}
          </div>
          {allowBulkDownload && <button type="button" aria-pressed={bulkMode} onClick={() => setBulkOpen((previous) => !previous)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-teal-800 hover:border-teal-500 aria-pressed:border-teal-500 aria-pressed:bg-teal-50 dark:border-zinc-700 dark:text-teal-300 dark:aria-pressed:bg-teal-950">
            <Download aria-hidden="true" className="size-3.5" /> Bulk download
          </button>}
          <button type="button" disabled={loading} aria-label="Refresh files" title="Refresh files" onClick={page.refresh} className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-teal-500 hover:text-teal-700 disabled:cursor-default dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-teal-300">
            <RefreshCw aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      {showQuestionUsage && <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-zinc-800 sm:px-5">
        <span className="hidden text-xs font-semibold text-slate-600 dark:text-zinc-300 sm:inline">Question usage</span>
        <div role="group" aria-label="Filter files by question attachment" className="flex max-w-full items-center gap-1.5 overflow-x-auto whitespace-nowrap sm:flex-wrap">
          {USAGE_FILTERS.map(({ id, label, dot }) => (
            <button
              key={id}
              type="button"
              aria-pressed={usageFilter === id}
              onClick={() => changeFilters({ usage: id })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 aria-pressed:border-slate-200 aria-pressed:bg-slate-100 aria-pressed:text-slate-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:aria-pressed:border-zinc-700 dark:aria-pressed:bg-zinc-800 dark:aria-pressed:text-white"
            >
              <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
              {label}
              <span className="hidden min-w-[5ch] text-right tabular-nums opacity-75 sm:inline">
                <LoadingNumber loading={page.countsLoading && counts[id] == null} value={counts[id]} fallback="" />
              </span>
            </button>
          ))}
        </div>
      </div>}

      {error && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-3 border-b border-rose-500/25 bg-rose-50 px-5 py-3 text-sm text-rose-800 dark:bg-rose-950/45 dark:text-rose-200">
          {error}
          <button type="button" onClick={page.refresh} className="cursor-pointer font-semibold underline">Retry</button>
        </div>
      )}
      {notice && (
        <p role={notice.error ? 'alert' : 'status'} className={`shrink-0 border-b px-5 py-2.5 text-sm ${notice.error
          ? 'border-rose-500/25 bg-rose-50 text-rose-800 dark:bg-rose-950/45 dark:text-rose-200'
          : 'border-teal-500/25 bg-teal-50 text-teal-800 dark:bg-teal-950/45 dark:text-teal-200'}`}>
          {notice.text}
        </p>
      )}

      {bulkMode && <BulkFileDownload files={matching} loading={loading} filesRef={filesRef} targets={targets} />}

      {mode === 'cards' && targets.map(({ itemId, preview }) => {
        const file = filesByItem.get(itemId);
        return file && preview && createPortal(
          <FileCardPreview file={file} target={preview} />, preview, `${itemId}:${file.assetId}:${file.url}`,
        );
      })}

      {targets.map(({ itemId, target }) => {
        const badge = fileBadges.get(itemId);
        return badge && createPortal(
          <span className={`media-file-badge ${badge.tone}`}>
            {badge.context && <span className="sr-only">{badge.context} </span>}
            {badge.linked && <Link2 aria-hidden="true" className="size-3 shrink-0" />}
            {badge.label}
          </span>, target, itemId,
        );
      })}

      <div className="flex min-h-0 flex-1 flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_230px] xl:grid-rows-[minmax(0,1fr)]">
        <div
          ref={filesRef}
          role="region"
          aria-label="Files on this page"
          tabIndex={0}
          className="media-picker-files relative order-last min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-slate-50/60 [overflow-anchor:none] [scrollbar-gutter:stable] focus-visible:outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-teal-600 xl:order-first dark:bg-zinc-950/55"
        >
          {hasFiles ? (
            <div
              className={`media-explorer ${mode === 'table' ? 'media-explorer-table' : 'media-explorer-grid'} ${darkMode ? 'media-explorer-dark' : ''} ${bulkMode ? 'media-explorer-bulk' : ''}`}
            >
              <Theme fonts={false}>
                <Filemanager
                  key={recycled ? 'recycle-bin' : 'files'}
                  ref={apiRef}
                  init={connectPreview}
                  data={matching}
                  mode={mode}
                  readonly
                  icons="simple"
                  previews={noBuiltInPreview}
                  menuOptions={fileMenuOptions}
                  onSelectFile={selectFile}
                  onSortFiles={syncSort}
                  onOpenFile={(event) => handleFileAction(event, onPreview)}
                  onDownloadFile={(event) => handleFileAction(event, downloadMedia)}
                />
              </Theme>
            </div>
          ) : loading ? <FileExplorerSkeleton mode={mode} /> : (
            <div className="grid min-h-64 place-items-center px-4 py-10 text-center">
              <div>
                <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                  <FolderOpen aria-hidden="true" className="size-6" />
                </div>
                <p className="font-bold">
                  {error ? 'Files unavailable' : hasFilters ? 'No matching files' : folderEmptyMessage || 'No files here yet'}
                </p>
                {!error && (hasFilters || (!folderEmptyMessage && onUpload)) && (
                  <button
                    type="button"
                    onClick={hasFilters ? () => changeFilters({ query: '', usage: 'all' }) : onUpload}
                    className="mt-2 cursor-pointer text-sm font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
                  >
                    {hasFilters ? 'Clear filters' : 'Upload files'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        <FileDetails key={selected?.assetId || 'empty'} file={selected || null} onPreview={onPreview} onQuestionUsage={onQuestionUsage}
          onDelete={onDelete} onRestore={onRestore} recycled={recycled} selection={selection} loadFileDetails={loadFileDetails} showQuestionUsage={showQuestionUsage} />
      </div>
      <div className="shrink-0">
          <TablePagination
            label={recycled ? 'Recycle Bin pages' : 'Media pages'}
            itemName="file"
            data={data}
            page={page.page}
            pageSize={page.pageSize}
            pageSizeOptions={FILE_PAGE_SIZES}
            pageSizeLabel="Files per page"
            loading={loading}
            error={error}
            onPageChange={(number) => { setSelectedFile(null); page.onPageChange(number); }}
            onPageSizeChange={(size) => { setSelectedFile(null); page.onPageSizeChange(size); }}
          />
      </div>
    </section>
  );
}
