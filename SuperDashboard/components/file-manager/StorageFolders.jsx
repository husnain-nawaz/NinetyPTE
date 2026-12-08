import { ChevronRight, Database, Folder, HardDrive } from 'lucide-react';

const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

export default function StorageFolders({ folder, onOpen, refreshedAt, loading }) {
  const crumbs = [];
  for (let current = folder; current; current = current.parent) crumbs.unshift(current);

  return (
    <section aria-label="Storage folders" className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Storage folder path" className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-semibold">
          {crumbs.map((entry) => (
            <div key={entry.id} className="flex min-w-0 items-center gap-1.5">
              {entry.parent && <ChevronRight aria-hidden="true" className="size-3 shrink-0 text-slate-400" />}
              {entry.id === folder.id ? (
                <span aria-current="page" className="break-all rounded-md bg-teal-50 px-2 py-1 text-teal-800 dark:bg-teal-950 dark:text-teal-200">{entry.label}</span>
              ) : (
                <button type="button" onClick={() => onOpen(entry.id)} className="cursor-pointer break-all rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
                  {entry.label}
                </button>
              )}
            </div>
          ))}
        </nav>
        <span className="text-xs text-slate-500 dark:text-zinc-400">
          {refreshedAt ? `Last checked ${timeFormat.format(refreshedAt)}` : loading ? 'Checking storage…' : 'Storage check unavailable'}
        </span>
      </div>
      {folder.children.length > 0 && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
          {folder.children.map((child) => {
            const Icon = child.id === '/mysql-legacy' ? Database : folder.id === '/' ? HardDrive : Folder;
            return (
              <button
                key={child.id}
                type="button"
                onClick={() => onOpen(child.id)}
                className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left hover:border-teal-500 hover:bg-teal-50 dark:border-zinc-700 dark:bg-zinc-950/60 dark:hover:border-teal-500 dark:hover:bg-teal-950/50"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold" title={child.label}>{child.label}</span>
                  <span className="block text-[11px] text-slate-500 dark:text-zinc-400">{child.count} {child.count === 1 ? 'file' : 'files'}</span>
                </span>
                <ChevronRight aria-hidden="true" className="hidden size-4 shrink-0 text-slate-400 sm:block" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
