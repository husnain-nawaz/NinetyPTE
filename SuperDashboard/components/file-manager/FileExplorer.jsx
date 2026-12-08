import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Grid2X2, List, LoaderCircle, RefreshCw, Search, X } from 'lucide-react';
import { Filemanager, Willow, WillowDark, getMenuOptions } from '@svar-ui/react-filemanager';
import '@svar-ui/react-filemanager/all.css';
import FileDetails from './FileDetails';
import { downloadMedia } from './fileManagerMedia';
import './fileExplorer.css';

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

function fileMenuOptions(mode) {
  return getMenuOptions(mode || 'file').filter((option) => option.id === 'download');
}

function imagePreview(file) {
  return file.purpose === 'image' ? file.url : null;
}

export default function FileExplorer({ files, collection, darkMode, loading, error, onRefresh, onUpload, onPreview }) {
  const apiRef = useRef(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [mode, setMode] = useState('cards');
  const [selectedId, setSelectedId] = useState(null);
  const Theme = darkMode ? WillowDark : Willow;
  const search = query.trim().toLowerCase();
  const matching = useMemo(() => (
    (files || []).filter((file) =>
      (collection.id === 'all' || file.purpose === collection.id) &&
      (!search || file.name.toLowerCase().includes(search))
    )
  ), [files, collection.id, search]);
  const selected = matching.find((file) => file.id === selectedId);
  const hasFiles = matching.length > 0;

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
    if (match) setSort(match[0]);
  };

  const selectFile = () => {
    const current = apiRef.current?.getState();
    setSelectedId(current?.panels[current.activePanel]?.selected.at(-1) || null);
  };

  const handleFileAction = ({ id }, action) => {
    const file = matching.find((item) => item.id === id);
    if (file) action(file);
  };

  return (
    <section aria-label="Media explorer" aria-busy={loading} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-zinc-800 sm:px-5">
        <div className="min-w-32">
          <h2 className="text-base font-extrabold">{collection.label}</h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {loading && !files ? 'Loading files…' : `${matching.length} ${matching.length === 1 ? 'file' : 'files'}`}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-[9rem] flex-1 sm:w-48">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500 dark:text-zinc-400" />
            <input
              aria-label="Search files"
              placeholder="Search files"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:focus:border-teal-400"
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute inset-y-0 right-0 grid w-8 cursor-pointer place-items-center text-slate-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-300">
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
          <select aria-label="Sort files" value={sort} onChange={(event) => setSort(event.target.value)} className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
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
            <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-rose-500/25 bg-rose-50 px-5 py-3 text-sm text-rose-800 dark:bg-rose-950/45 dark:text-rose-200">
          {error}
          <button type="button" onClick={onRefresh} className="cursor-pointer font-semibold underline">Retry</button>
        </div>
      )}

      <div className="grid xl:grid-cols-[minmax(0,1fr)_250px]">
        <div className="order-last min-w-0 bg-slate-50/60 dark:bg-zinc-950/55 xl:order-first">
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
          ) : (
            <div className="grid min-h-64 place-items-center px-4 py-10 text-center">
              {loading ? (
                <p role="status" className="inline-flex items-center gap-2 text-sm text-slate-500 dark:text-zinc-400">
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Loading media
                </p>
              ) : (
                <div>
                  <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                    <FolderOpen aria-hidden="true" className="size-6" />
                  </div>
                  <p className="font-bold">{search ? 'No matching files' : error ? 'Files unavailable' : 'No files here yet'}</p>
                  {!error && (
                    <button type="button" onClick={search ? () => setQuery('') : onUpload} className="mt-2 cursor-pointer text-sm font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300">
                      {search ? 'Clear search' : 'Upload files'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        <FileDetails key={selected?.id || 'empty'} file={selected} onPreview={onPreview} />
      </div>
    </section>
  );
}
