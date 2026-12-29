import { Fragment, useLayoutEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';

const buttonClass = 'grid h-8 min-w-8 cursor-pointer place-items-center rounded-lg border border-slate-200 px-2 font-semibold hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 aria-disabled:cursor-default aria-disabled:opacity-40 dark:border-zinc-700';

export function TableViewport({ label, loading, fillHeight = false, fitContent = false, className = '', children }) {
  const scrollRef = useRef(null);
  useLayoutEffect(() => {
    if (loading) scrollRef.current.scrollTop = 0;
  }, [loading]);

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label={label}
      aria-busy={Boolean(loading)}
      tabIndex={0}
      className={`relative @container overflow-auto outline-offset-[-2px] [overflow-anchor:none] [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:outline-cyan-600 ${
        fillHeight ? 'h-[clamp(22rem,55svh,28rem)] lg:h-0 lg:min-h-[min(26rem,65svh)] lg:flex-1 lg:[contain:size]'
          : fitContent ? 'max-h-[min(58svh,32rem)]' : 'h-80 sm:h-96'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function TablePagination({
  label, itemName, data, page, pageSize, loading, error, onPageChange, onPageSizeChange,
  pageSizeOptions = [10, 20, 50], pageSizeLabel = 'Rows per page', hideSinglePage = false,
}) {
  const totalPages = Math.max(page, data?.totalPages || 1);
  const pages = [...new Set([1, Math.max(1, page - 1), page, Math.min(totalPages, page + 1), totalPages])];
  const first = data ? (data.page - 1) * data.pageSize + 1 : 0;
  const last = data ? first + data.items.length - 1 : 0;
  const showRange = data && (!loading || (data.page === page && data.pageSize === pageSize));
  const unavailable = loading || Boolean(error) || !data;
  const navigationButton = onPageSizeChange ? buttonClass : `${buttonClass} max-sm:min-h-11 max-sm:min-w-11`;
  const plural = `${itemName}s`;
  const range = data?.items.length
    ? `${first}–${last} of ${data.total} ${data.total === 1 ? itemName : plural}`
    : `0 ${plural}`;

  function goTo(nextPage) {
    if (!unavailable && nextPage !== page && nextPage >= 1 && nextPage <= totalPages) onPageChange(nextPage);
  }

  return (
    <nav aria-label={label} className="flex flex-col justify-between gap-2.5 border-t border-slate-200 px-4 py-3 text-xs sm:flex-row sm:items-center dark:border-zinc-800">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {onPageSizeChange && <label className="inline-flex shrink-0 items-center gap-2 font-medium">
          {pageSizeLabel}
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2 font-semibold focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-[#0d0f12]"
          >
            {pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>}
        <p role="status" className="min-h-4 min-w-0 truncate tabular-nums text-slate-500 dark:text-zinc-400">
          <LoadingNumber loading={loading && !showRange} value={error ? 'Results unavailable' : showRange ? range : null} fallback="" className="w-16 max-w-full" />
        </p>
      </div>
      <div className={`flex shrink-0 items-center justify-end gap-1 ${onPageSizeChange ? '' : 'flex-wrap'} ${hideSinglePage && totalPages === 1 ? 'invisible' : ''}`} aria-label={`Page ${page} of ${totalPages}`}>
        <button type="button" aria-label="Previous page" aria-disabled={unavailable || page <= 1} onClick={() => goTo(page - 1)} className={navigationButton}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        {pages.map((number, index) => (
          <Fragment key={number}>
            {number - pages[index - 1] > 1 && <span aria-hidden="true" className="px-1 text-slate-400">…</span>}
            <button
              type="button"
              aria-label={`Page ${number}`}
              aria-current={number === page ? 'page' : undefined}
              aria-disabled={unavailable && number !== page}
              onClick={() => goTo(number)}
              className={`${navigationButton} ${number === page ? 'border-cyan-600 bg-cyan-700 text-white dark:border-cyan-500' : ''}`}
            >
              {number}
            </button>
          </Fragment>
        ))}
        <button type="button" aria-label="Next page" aria-disabled={unavailable || page >= totalPages} onClick={() => goTo(page + 1)} className={navigationButton}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
    </nav>
  );
}
