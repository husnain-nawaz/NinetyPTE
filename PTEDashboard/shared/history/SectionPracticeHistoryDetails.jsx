import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';

const scorePillClass = 'inline-flex h-7 w-[4.75rem] shrink-0 items-center justify-center gap-1.5 rounded-full border bg-white text-xs font-semibold tabular-nums';
const scoreButtonClass = 'inline-flex h-7 w-20 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-bold sm:w-24';
const pageArrowClass = 'w-7 h-7 rounded-lg flex items-center justify-center text-slate-400';

export function PracticeDetailRow({ row, code, theme, questionPending = false, onSelect }) {
  return (
    <div
      aria-hidden={!row || undefined}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3 bg-white px-3 py-3.5 transition-colors hover:bg-slate-50/60 sm:gap-x-3 sm:px-4 md:grid-cols-[minmax(0,1fr)_12rem_minmax(0,1fr)] md:gap-x-5"
    >
      <div className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
        {row ? (
          <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${theme.codeBg} text-[11px] font-bold text-white sm:size-10`}>
            {code}
          </span>
        ) : <Shimmer className="size-9 shrink-0 rounded-lg sm:size-10" />}
        <div className="min-w-0 flex-1 space-y-0.5">
          {!row || questionPending ? (
            <>
              <div className="flex h-5 items-center"><Shimmer className="h-3.5 w-44 max-w-full" /></div>
              <div className="flex h-4 items-center"><Shimmer className="h-2.5 w-20 max-w-full" /></div>
            </>
          ) : (
            <>
              <p className="truncate text-sm font-semibold leading-5 text-slate-800" title={row.title}>{row.title}</p>
              <p className="truncate text-xs leading-4 text-slate-500" title={row.qid}>{row.qid}</p>
            </>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-2.5 md:justify-center">
        {row ? (
          <>
            {row.badges.map((badge) => (
              <span key={badge.skill} className={`${scorePillClass} border-[#67e0d8] text-[#23b6ae]`}>
                <span className="w-5 h-5 rounded-full bg-[#3dc8c1] text-white text-[10px] font-extrabold flex items-center justify-center">
                  {badge.skill}
                </span>
                <span>{badge.value}</span>
              </span>
            ))}
            <button
              type="button"
              onClick={() => onSelect(row)}
              className={`${scoreButtonClass} cursor-pointer bg-[#eb8c44] text-white shadow-2xs transition hover:bg-[#d97831]`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{row.scoreMeta.buttonLabel}</span>
            </button>
          </>
        ) : (
          <>
            <span className={`${scorePillClass} border-slate-100`}>
              <Shimmer className="size-5 rounded-full" />
              <Shimmer className="h-3 w-8" />
            </span>
            <Shimmer className="h-7 w-20 shrink-0 rounded-full sm:w-24" />
          </>
        )}
      </div>

      <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5 justify-self-end">
        {row ? (
          <>
            <span className="inline-flex h-6 min-w-20 items-center justify-center whitespace-nowrap rounded-md bg-[#dff5e3] px-2.5 text-[11px] font-semibold text-[#289c46] tabular-nums">
              Practiced ({row.practicedCount})
            </span>
            {row.isPrediction && (
              <span className="rounded bg-[#dff4f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#1ea7a1]">
                Prediction
              </span>
            )}
          </>
        ) : <Shimmer className="h-6 w-20 rounded-md" />}
      </div>
    </div>
  );
}

function PageArrow({ children, label, onClick, disabled, pending }) {
  return pending ? (
    <span className={pageArrowClass} aria-hidden="true"><Shimmer className="h-3 w-2" /></span>
  ) : (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`${pageArrowClass} hover:bg-slate-100 disabled:opacity-40 cursor-pointer`}
    >
      {children}
    </button>
  );
}

export function PracticeDetailsPagination({ page, totalPages, first, last, total, pending, onPageChange }) {
  return (
    <div aria-hidden={pending || undefined} className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3">
      <span className="hidden sm:block w-28" />
      <p className="flex min-h-[1.5em] items-center text-[11px] font-medium text-slate-500">
        {pending ? <Shimmer className="h-3 w-28" /> : `showing ${first} - ${last} out of ${total}`}
      </p>
      <div className="flex items-center gap-2">
        <PageArrow label="Previous page" disabled={page === 1} onClick={() => onPageChange(page - 1)} pending={pending}>
          <ChevronLeft className="w-4 h-4" />
        </PageArrow>
        {Array.from({ length: totalPages }, (_, index) => {
          const pageNum = index + 1;
          const active = pageNum === page;
          return pending ? (
            <Shimmer key={pageNum} className={`size-7 rounded-lg ${active ? 'rotate-45' : ''}`} />
          ) : (
            <button
              key={pageNum}
              type="button"
              onClick={() => onPageChange(pageNum)}
              aria-current={active ? 'page' : undefined}
              className={`w-7 h-7 rounded-lg text-xs font-bold transition cursor-pointer ${
                active ? 'bg-[#3dc8c1] text-white rotate-45 shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className={active ? '-rotate-45 inline-block' : ''}>{pageNum}</span>
            </button>
          );
        })}
        <PageArrow label="Next page" disabled={page === totalPages} onClick={() => onPageChange(page + 1)} pending={pending}>
          <ChevronRight className="w-4 h-4" />
        </PageArrow>
      </div>
    </div>
  );
}
