import { Bookmark } from 'lucide-react';
import CyanBarsLoader from '../CyanBarsLoader';
import { formatQuestionReference } from '../../../backend/shared/questionReference.js';
import { SKILL_THEME } from './questionSearchCatalog';

/**
 * Paginated question cards list with task badge, Appeared count pill, and Bookmark toggle.
 */
export default function SearchQuestionResultsList({
  questions = [],
  taskMeta,
  loading = false,
  visibleCount = 10,
  bookmarkedIds = {},
  onToggleBookmark,
  onSelectQuestion,
  onViewMore,
  onShowLess,
}) {
  const theme = SKILL_THEME[taskMeta?.skill] || SKILL_THEME.speaking;
  const visibleQuestions = questions.slice(0, visibleCount);
  const hasMore = questions.length > visibleCount;
  const canCollapse = visibleCount > 10 && questions.length > 10;

  return (
    <section
      aria-label="Matching questions"
      className="rounded-2xl bg-[#eff9f9] dark:bg-[#132226] p-4 sm:p-5 space-y-3"
    >
      {loading ? (
        <div className="py-10 flex justify-center">
          <CyanBarsLoader label={`Loading ${taskMeta?.title || 'questions'}`} />
        </div>
      ) : visibleQuestions.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#181c23] border border-slate-200/80 dark:border-zinc-800 px-5 py-8 text-center text-sm text-slate-500 dark:text-zinc-400">
          No matching questions found in {taskMeta?.title || 'this module'}.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleQuestions.map((question) => {
            const bookmarked = Boolean(bookmarkedIds[question.id]);
            const appeared = Number(question.appearedCount) || 0;
            const snippet =
              question.contentSnippet ||
              question.transcriptText ||
              `Practice item for ${taskMeta?.title || 'PTE'}.`;

            return (
              <div
                key={question.id}
                onClick={() => onSelectQuestion(question)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectQuestion(question);
                  }
                }}
                className="group rounded-xl bg-white dark:bg-[#181c23] border border-slate-200/80 dark:border-zinc-800 hover:border-[#4bd5cc] px-4 sm:px-5 py-3 flex items-center justify-between gap-4 shadow-2xs transition cursor-pointer"
              >
                <div className="min-w-0 flex items-center gap-4 sm:gap-6 flex-1">
                  <span className="text-xs sm:text-[13px] font-semibold text-[#1db3a8] tabular-nums shrink-0 w-24 sm:w-28 truncate">
                    {formatQuestionReference(question)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-100 group-hover:text-[#0b4a7b] dark:group-hover:text-[#4bd5cc] truncate">
                      {question.title}
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {snippet}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                  <span
                    className={`size-7 rounded-full ${theme.badgeBg} text-white text-[10px] font-extrabold flex items-center justify-center shrink-0`}
                  >
                    {taskMeta?.code || 'PTE'}
                  </span>

                  <span className="hidden sm:inline-flex items-center rounded-full border border-[#bceee9] dark:border-teal-800 bg-white dark:bg-transparent px-3 py-1 text-[11px] font-medium text-[#15a39b] dark:text-teal-300 tabular-nums">
                    Appeared ({appeared})
                  </span>

                  <button
                    type="button"
                    aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                    aria-pressed={bookmarked}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleBookmark(question.id);
                    }}
                    className={`p-1 rounded transition cursor-pointer ${
                      bookmarked
                        ? 'text-[#1db3a8]'
                        : 'text-[#84d8d2] hover:text-[#1db3a8]'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(hasMore || canCollapse) && (
        <div className="pt-2 flex items-center justify-center gap-3">
          {hasMore && (
            <button
              type="button"
              onClick={onViewMore}
              className="rounded-full bg-[#4bd5cc] hover:bg-[#32b9b0] px-7 py-2 text-xs sm:text-sm font-bold text-white shadow-2xs transition cursor-pointer"
            >
              View More
            </button>
          )}
          {canCollapse && (
            <button
              type="button"
              onClick={onShowLess}
              className="rounded-full border border-[#8ce2dc] bg-white hover:bg-[#f4fdfc] px-5 py-2 text-xs sm:text-sm font-semibold text-[#15a39b] transition cursor-pointer"
            >
              Show Less
            </button>
          )}
        </div>
      )}
    </section>
  );
}
