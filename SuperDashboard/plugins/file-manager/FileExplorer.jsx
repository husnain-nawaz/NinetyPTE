import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Grid2X2, List, RefreshCw, Search, X } from 'lucide-react';
import { Filemanager, Willow, WillowDark, getMenuOptions } from '@svar-ui/react-filemanager';
import '@svar-ui/react-filemanager/all.css';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { TablePagination } from '../../components/PaginatedTable';
import FileDetails from './FileDetails';
import FileExplorerSkeleton from './FileExplorerSkeleton';
import { downloadMedia, questionUsageStatus } from './fileManagerMedia';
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

function imagePreview(file) {
  return file.purpose === 'image' ? file.url : null;
}

export default function FileExplorer({ files, collection, darkMode, loading, error, onRefresh, onUpload, onPreview, onQuestionUsage, onDelete, selection, folderEmptyMessage, pagination, loadQuestionUsage, showQuestionUsage = true }) {
  const apiRef = useRef(null);
  const filesRef = useRef(null);
  const [localFilters, setLocalFilters] = useState({ query: '', sort: 'newest', usage: 'all' });
  const [mode, setMode] = useState('cards');
  const [selectedId, setSelectedId] = useState(null);
  const Theme = darkMode ? WillowDark : Willow;
  const { query, sort, usage: usageFilter } = pagination?.filters ?? localFilters;
  const changeFilters = (change) => {
    if (pagination) {
      setSelectedId(null);
      pagination.onFilterChange(change);
    } else {
      setLocalFilters((previous) => ({ ...previous, ...change }));
    }
  };
  const search = query.trim().toLowerCase();
  const isPaginated = Boolean(pagination);
  const collectionMatches = useMemo(() => (
    isPaginated ? files || [] : (files || []).filter((file) =>
      (collection.id === 'all' || file.purpose === collection.id) &&
      (!search || file.name.toLowerCase().includes(search))
    )
  ), [files, collection.id, search, isPaginated]);
  const { filtered: matching, counts: localCounts } = useMemo(() => {
    if (isPaginated) return { filtered: collectionMatches };
    const counts = { all: collectionMatches.length, attached: 0, unattached: 0, unknown: 0 };
    const filtered = collectionMatches.filter((file) => {
      const status = questionUsageStatus(file);
      counts[status] += 1;
      return usageFilter === 'all' || usageFilter === status;
    });
    return { counts, filtered };
  }, [collectionMatches, usageFilter, isPaginated]);
  const total = isPaginated ? pagination.data?.total : files ? matching.length : undefined;
  const counts = isPaginated ? pagination.counts ?? { [usageFilter]: total } : files ? localCounts : {};
  const selected = matching.find((file) => file.assetId === selectedId);
  const hasFiles = matching.length > 0;

  useLayoutEffect(() => {
    if (isPaginated && loading) filesRef.current.scrollTop = 0;
  }, [isPaginated, loading]);

  const connectPreview = useCallback((api) => {
    api.intercept('show-preview', ({ mode: open }) => {
      const { panels, activePanel } = api.getState();
      const file = api.getFile(panels[activePanel].selected.at(-1));
      if (open && file?.url) onPreview(file);
      return false;
    });
  }, [onPreview]);

  useEffect(() => {
    if (!hasFiles) return;
    const { key, order } = SORTS[sort];
    apiRef.current?.exec('sort-files', { key, order });
  }, [sort, hasFiles, darkMode, mode]);

  const syncSort = ({ key, order }) => {
    const match = Object.entries(SORTS).find(([, option]) => option.key === key && option.order === order);
    if (match && sort !== match[0]) changeFilters({ sort: match[0] });
  };

  const selectFile = () => {
    const api = apiRef.current;
    const current = api?.getState();
    const path = current?.panels[current.activePanel]?.selected.at(-1);
    setSelectedId(path ? api.getFile(path)?.assetId ?? null : null);
  };

  const handleFileAction = ({ id }, action) => {
    const file = matching.find((item) => item.id === id);
    if (file) action(file);
  };

  return (
    <section aria-label="Media explorer" aria-busy={loading} className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${isPaginated ? 'media-picker-explorer flex min-h-0 flex-1 flex-col' : ''}`}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-zinc-800 sm:px-5">
        <div className="min-w-32">
          <h2 className="text-base font-extrabold">{collection.label}</h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {total ?? '—'} {total === 1 ? 'file' : 'files'}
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
          <button type="button" disabled={loading} aria-label="Refresh files" title="Refresh files" onClick={onRefresh} className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-teal-500 hover:text-teal-700 disabled:cursor-default dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-teal-300">
            <RefreshCw aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      {showQuestionUsage && <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-zinc-800 sm:px-5">
        <span className={`text-xs font-semibold text-slate-600 dark:text-zinc-300 ${isPaginated ? 'hidden sm:inline' : ''}`}>Question usage</span>
        <div role="group" aria-label="Filter files by question attachment" className={`flex items-center gap-1.5 ${isPaginated ? 'max-w-full overflow-x-auto whitespace-nowrap sm:flex-wrap' : 'flex-wrap'}`}>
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
              <span className={`min-w-4 text-right tabular-nums opacity-75 ${isPaginated ? 'hidden sm:inline' : ''}`}>
                {counts[id] ?? '—'}
              </span>
            </button>
          ))}
        </div>
        {usageFilter !== 'all' && counts.unknown > 0 && (
          <p className="text-xs text-slate-500 dark:text-zinc-400">Usage unavailable for {counts.unknown} {counts.unknown === 1 ? 'file' : 'files'}</p>
        )}
      </div>}

      {error && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-3 border-b border-rose-500/25 bg-rose-50 px-5 py-3 text-sm text-rose-800 dark:bg-rose-950/45 dark:text-rose-200">
          {error}
          <button type="button" onClick={onRefresh} className="cursor-pointer font-semibold underline">Retry</button>
        </div>
      )}

      <div className={isPaginated ? 'flex min-h-0 flex-1 flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_230px] xl:grid-rows-[minmax(0,1fr)]' : 'grid xl:grid-cols-[minmax(0,1fr)_250px]'}>
        <div
          ref={filesRef}
          role={isPaginated ? 'region' : undefined}
          aria-label={isPaginated ? 'Files on this page' : undefined}
          tabIndex={isPaginated ? 0 : undefined}
          className={`relative order-last min-w-0 bg-slate-50/60 dark:bg-zinc-950/55 xl:order-first ${isPaginated ? 'media-picker-files min-h-0 flex-1 overflow-auto overscroll-contain [scrollbar-gutter:stable] focus-visible:outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-teal-600' : ''}`}
        >
          {loading && hasFiles && (
            <LoadingSkeleton label="Refreshing files" className="pointer-events-none absolute inset-x-0 top-0 z-10">
              <Shimmer className="h-1 rounded-none" />
            </LoadingSkeleton>
          )}
          {hasFiles ? (
            <div
              className={`media-explorer ${mode === 'table' ? 'media-explorer-table' : 'media-explorer-grid'} ${darkMode ? 'media-explorer-dark' : ''}`}
              style={mode === 'table' ? { '--media-table-height': `${matching.length * 42 + 48}px` } : undefined}
            >
              <Theme fonts={false}>
                <Filemanager
                  ref={apiRef}
                  init={connectPreview}
                  data={matching}
                  mode={mode}
                  readonly
                  icons="simple"
                  previews={imagePreview}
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
                  {error ? 'Files unavailable' : search || usageFilter !== 'all' ? 'No matching files' : folderEmptyMessage || 'No files here yet'}
                </p>
                {!error && (search || usageFilter !== 'all' || !folderEmptyMessage) && (
                  <button
                    type="button"
                    onClick={search || usageFilter !== 'all' ? () => changeFilters({ query: '', usage: 'all' }) : onUpload}
                    className="mt-2 cursor-pointer text-sm font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
                  >
                    {search || usageFilter !== 'all' ? 'Clear filters' : 'Upload files'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        <FileDetails key={selected?.assetId || 'empty'} file={selected} onPreview={onPreview} onQuestionUsage={onQuestionUsage} onDelete={onDelete} selection={selection} loadQuestionUsage={loadQuestionUsage} showQuestionUsage={showQuestionUsage} compact={isPaginated} />
      </div>
      {pagination && (
        <div className="shrink-0">
          <TablePagination
            label="Media pages"
            itemName="file"
            data={pagination.data}
            page={pagination.page}
            pageSize={pagination.pageSize}
            pageSizeOptions={FILE_PAGE_SIZES}
            pageSizeLabel="Files per page"
            loading={loading}
            error={error}
            onPageChange={(page) => { setSelectedId(null); pagination.onPageChange(page); }}
            onPageSizeChange={(size) => { setSelectedId(null); pagination.onPageSizeChange(size); }}
          />
        </div>
      )}
    </section>
  );
}
