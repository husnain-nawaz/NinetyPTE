import { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Database, Folder, HardDrive } from 'lucide-react';
import { APEX_PANEL_NAME } from '../../../backend/shared/apexPanel.js';
import { JOB_RESUME_FOLDER } from '../../../backend/shared/jobListings.js';
import { isUserPracticeFolder } from '../../../backend/modules/media/practiceRecordingPaths.js';
import { LoadingNumber, LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { FILE_COLLECTIONS } from './fileManagerCollections';

const itemClass = 'flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800';
const activeClass = 'aria-[current=page]:bg-teal-50 aria-[current=page]:text-teal-800 aria-pressed:bg-teal-50 aria-pressed:text-teal-800 dark:aria-[current=page]:bg-teal-950/60 dark:aria-[current=page]:text-teal-300 dark:aria-pressed:bg-teal-950/60 dark:aria-pressed:text-teal-300';
const sectionLabelClass = 'px-2 pt-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400';
const countClass = 'min-w-[5ch] shrink-0 text-right text-[10px] tabular-nums opacity-75';
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

function FolderItem({ folder, activeFolderId, currentPath, expanded, onToggle, onOpen }) {
  const hasChildren = folder.children.length > 0;
  const isOpen = hasChildren && (expanded[folder.id] ?? currentPath.has(folder.id));
  const Icon = folder.id === '/mysql-legacy' ? Database : folder.parent?.id === '/' ? HardDrive : Folder;

  return (
    <li>
      <div className="flex items-center gap-0.5">
        {hasChildren ? (
          <button
            type="button"
            aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${folder.label}`}
            aria-expanded={isOpen}
            onClick={() => onToggle(folder.id, !isOpen)}
            className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            {isOpen ? <ChevronDown aria-hidden="true" className="size-3.5" /> : <ChevronRight aria-hidden="true" className="size-3.5" />}
          </button>
        ) : <span className="w-6 shrink-0" />}
        <button
          type="button"
          aria-current={activeFolderId === folder.id ? 'page' : undefined}
          onClick={() => {
            if (hasChildren) onToggle(folder.id, true);
            onOpen(folder.id);
          }}
          className={`${itemClass} ${activeClass}`}
        >
          <Icon aria-hidden="true" className="size-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
          <span className="flex-1 truncate" title={folder.label}>{folder.label}</span>
          <span className={countClass}>{folder.count}</span>
        </button>
      </div>
      {isOpen && (
        <ul className="ml-3 space-y-0.5 border-l border-slate-200 pl-1.5 dark:border-zinc-800">
          {folder.children.map((child) => (
            <FolderItem key={child.id} folder={child} activeFolderId={activeFolderId} currentPath={currentPath} expanded={expanded} onToggle={onToggle} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function FileManagerNavigation({
  storage, activeFolder, folderId, collection, onBack, onOpenFolder, onSelectCollection, onNavigate,
}) {
  const [expanded, setExpanded] = useState({});
  const root = storage.tree?.get('/');
  const countsLoading = !root && !storage.error;
  const currentPath = new Set();
  for (let folder = activeFolder; folder; folder = folder.parent) currentPath.add(folder.id);
  const openFolder = (id) => {
    onOpenFolder(id);
    onNavigate?.();
  };
  const selectCollection = (id) => {
    onSelectCollection(id);
    onNavigate?.();
  };
  const toggleFolder = (id, open) => setExpanded((previous) => ({ ...previous, [id]: open }));
  const { Icon: AllFilesIcon } = FILE_COLLECTIONS[0];

  return (
    <div className="space-y-1">
      <button
        type="button"
        data-file-manager-back
        onClick={onBack}
        className={`${itemClass} mb-2 w-full border border-slate-200 dark:border-zinc-800`}
      >
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
        Back to {APEX_PANEL_NAME} Navigation
      </button>

      <button type="button" aria-current={folderId === '/' && collection === 'all' ? 'page' : undefined} onClick={() => openFolder('/')} className={`${itemClass} ${activeClass} w-full`}>
        <AllFilesIcon aria-hidden="true" className="size-4 shrink-0 text-teal-600 dark:text-teal-400" />
        <span className="flex-1">All files</span>
        <span className={countClass}>
          <LoadingNumber loading={countsLoading} value={root?.count} fallback="" />
        </span>
      </button>

      {folderId !== JOB_RESUME_FOLDER && !isUserPracticeFolder(folderId) && <><p className={sectionLabelClass}>File type</p>
      <div role="group" aria-label="Filter files by type" className="space-y-0.5">
        {FILE_COLLECTIONS.map(({ id, label, Icon }) => {
          const count = activeFolder ? activeFolder.counts[id] ?? 0 : null;
          return (
            <button key={id} type="button" aria-pressed={id === collection} onClick={() => selectCollection(id)} className={`${itemClass} ${activeClass} w-full`}>
              <Icon aria-hidden="true" className="size-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
              <span className="flex-1">{id === 'all' ? 'All types' : label}</span>
              {id !== 'all' && (
                <span className={countClass}>
                  <LoadingNumber loading={countsLoading && count == null} value={count} fallback="" />
                </span>
              )}
            </button>
          );
        })}
      </div></>}

      <p className={sectionLabelClass}>Storage folders</p>
      {root?.children.length > 0 && (
        <ul aria-label="Storage folders" className="space-y-0.5">
          {root.children.map((folder) => (
            <FolderItem key={folder.id} folder={folder} activeFolderId={folderId} currentPath={currentPath} expanded={expanded} onToggle={toggleFolder} onOpen={openFolder} />
          ))}
        </ul>
      )}
      {root?.children.length === 0 && <p className="px-2 py-1 text-xs text-slate-500 dark:text-zinc-400">No storage folders</p>}
      {countsLoading && (
        <LoadingSkeleton label="Loading storage folders" className="space-y-2 px-2 py-1">
          <Shimmer className="h-7 w-full" />
          <Shimmer className="h-7 w-5/6" />
        </LoadingSkeleton>
      )}
      {storage.error && (
        <div role="alert" className="space-y-1 rounded-lg border border-rose-200 px-2 py-1.5 text-xs text-rose-800 dark:border-rose-900 dark:text-rose-200">
          <p>{storage.error}</p>
          <button type="button" onClick={storage.refresh} className="cursor-pointer font-bold underline">Retry</button>
        </div>
      )}
      {storage.checkedAt && <p className="px-2 pt-2 text-[11px] text-slate-500 dark:text-zinc-400">Last checked {timeFormat.format(storage.checkedAt)}</p>}
    </div>
  );
}
