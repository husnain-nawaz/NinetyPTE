import { LoadingSkeleton, Shimmer, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import './fileExplorer.css';

export default function FileExplorerSkeleton({ mode }) {
  if (mode === 'table') {
    return (
      <LoadingSkeleton label="Loading media" className="h-[17rem] overflow-hidden">
        <table className="w-full table-fixed text-left" aria-hidden="true">
          <thead className="border-b border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <tr>
              <th className="w-3/5 px-4 py-3"><Shimmer className="h-3 w-14" /></th>
              <th className="px-4 py-3"><Shimmer className="h-3 w-8" /></th>
              <th className="px-4 py-3"><Shimmer className="h-3 w-12" /></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
            <TableRowsSkeleton cells={['h-4 w-3/4', 'h-3 w-1/2', 'h-3 w-2/3']} cellClassName="h-[42px] px-4" />
          </tbody>
        </table>
      </LoadingSkeleton>
    );
  }

  return (
    <LoadingSkeleton label="Loading media" className="media-resource-skeleton-grid">
      {['w-3/4', 'w-2/3', 'w-4/5', 'w-3/5', 'w-3/4', 'w-1/2'].map((width, index) => (
        <div key={index} className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <Shimmer variant="media" className="h-[var(--media-card-preview-height,112px)] rounded-none" />
          <div className="flex h-[var(--media-card-info-height,42px)] items-center border-t border-slate-200 px-2.5 dark:border-zinc-800">
            <Shimmer className={`h-3 ${width}`} />
          </div>
        </div>
      ))}
    </LoadingSkeleton>
  );
}
