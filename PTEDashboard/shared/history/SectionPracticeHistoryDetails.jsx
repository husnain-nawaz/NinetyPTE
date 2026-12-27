import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';

const scorePillClass = 'inline-flex items-center gap-2 rounded-full border bg-white pl-1 pr-3 py-0.5 text-xs font-semibold';
const pageArrowClass = 'w-7 h-7 rounded-lg flex items-center justify-center text-slate-400';

export function PracticeDetailRow({ row, code, theme, questionPending = false, onSelect }) {
  return (
    <div
      aria-hidden={!row || undefined}
      className="rounded-xl border border-slate-100 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:border-[#9be5de] transition"
    >
      <div className="flex items-center gap-3 min-w-[200px] sm:w-[260px]">
        {row ? (
          <span className={`w-7 h-7 rounded-md ${theme.codeBg} text-white font-bold text-[10px] flex items-center justify-center shrink-0`}>
            {code}
          </span>
        ) : <Shimmer className="size-7 shrink-0 rounded-md" />}
        <div className="min-w-0 flex items-center gap-2 text-xs">
          {!row || questionPending ? (
            <>
              <Shimmer className="h-3 w-14 shrink-0" />
              <Shimmer className="h-3 w-24 min-w-0" />
            </>
          ) : (
            <>
              <span className="font-medium text-slate-600 shrink-0">{row.qid}</span>
              <span className="font-semibold text-slate-800 truncate">{row.title}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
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
              className="inline-flex items-center gap-1.5 rounded-full bg-[#eb8c44] hover:bg-[#d97831] px-3.5 py-1 text-xs font-bold text-white shadow-2xs transition cursor-pointer"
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
            <Shimmer className="h-6 w-24 rounded-full" />
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 ml-auto">
        {row ? (
          <>
            <span className="rounded bg-[#dff5e3] px-2.5 py-0.5 text-[11px] font-semibold text-[#289c46]">
              Practiced ({row.practicedCount})
            </span>
            {row.isPrediction && (
              <span className="rounded bg-[#dff4f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#1ea7a1]">
                Prediction
              </span>
            )}
          </>
        ) : <Shimmer className="h-5 w-20 rounded" />}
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
