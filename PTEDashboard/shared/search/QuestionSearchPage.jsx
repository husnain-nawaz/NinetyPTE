import { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import { usePortal } from '../portalContext';
import { searchPracticeQuestions } from '../../practice-arena/services/practiceApi';
import {
  getSearchModuleColumns,
  resolveSearchTaskMeta,
} from './questionSearchCatalog';
import SearchModuleSelector from './SearchModuleSelector';
import SearchQuestionResultsList from './SearchQuestionResultsList';
import ReportMissingQuestionModal from './ReportMissingQuestionModal';

const PAGE_STEP = 10;

/**
 * Dedicated Practice Question Search page reached from the Practice Mega Menu search bar.
 * Lets students select one module task at a time, filter questions live, paginate with View More,
 * and jump directly into any matching question in Practice Arena.
 */
export default function QuestionSearchPage({ syncCoreMode = false }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { portalMode, setPortalMode } = usePortal();

  useEffect(() => {
    if (syncCoreMode) {
      setPortalMode('core');
    }
  }, [setPortalMode, syncCoreMode]);

  const isCoreMode = syncCoreMode || portalMode === 'core';
  const track = isCoreMode ? 'core' : 'academic';
  const columns = useMemo(() => getSearchModuleColumns(isCoreMode), [isCoreMode]);

  const [selectedTaskKey, setSelectedTaskKey] = useState('speaking/read-aloud');
  const [query, setQuery] = useState(() => (searchParams.get('q') || '').slice(0, 150));
  const [pagination, setPagination] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [bookmarkedIds, setBookmarkedIds] = useState({});
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Keep selectedTaskKey valid when toggling Academic <-> Core mode.
  const activeTaskKey = useMemo(() => {
    const allKeys = columns.flatMap((col) => col.items.map((item) => item.key));
    return allKeys.includes(selectedTaskKey) ? selectedTaskKey : allKeys[0] || 'speaking/read-aloud';
  }, [columns, selectedTaskKey]);

  const taskMeta = useMemo(
    () => resolveSearchTaskMeta(activeTaskKey, isCoreMode),
    [activeTaskKey, isCoreMode]
  );

  const searchKey = JSON.stringify([track, activeTaskKey, query, requestVersion]);
  const page = pagination?.key === searchKey ? pagination.page : 1;
  const current = result?.key === searchKey ? result : null;
  const loading = current?.page !== page;
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const found = await searchPracticeQuestions({
          track, skill: taskMeta.skill, taskSlug: taskMeta.slug, query, page, signal: controller.signal,
        });
        if (!controller.signal.aborted) setResult((previous) => ({
          ...found, key: searchKey, page,
          items: page > 1 && previous?.key === searchKey
            ? [...previous.items, ...found.items.filter(({ id }) => !previous.items.some((item) => item.id === id))]
            : found.items,
        }));
      } catch (error) {
        if (!controller.signal.aborted) setResult((previous) => ({
          key: searchKey, page, error: error.message, items: previous?.key === searchKey ? previous.items : [],
        }));
      }
    }, page === 1 && query.trim() ? 220 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [track, taskMeta.skill, taskMeta.slug, query, page, searchKey]);

  const handleSelectTask = (nextKey) => {
    setSelectedTaskKey(nextKey);
    setPagination(null);
  };

  const handleQueryChange = (val) => {
    setQuery(val);
    setPagination(null);
  };

  const handleToggleBookmark = (questionId) => {
    setBookmarkedIds((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const handleOpenQuestion = (question) => {
    const prefix = isCoreMode ? '/v1/core/practice' : '/v1/practice';
    navigate(`${prefix}/${taskMeta.skill}/${taskMeta.slug}`, {
      state: { questionId: question.id },
    });
  };

  const handleReportSubmitted = () => {
    setToastMessage('Thank you! Your new question report has been noted.');
    setTimeout(() => setToastMessage(''), 3000);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#fdfdfd] dark:bg-[#0b0e14]">
      <PTEDashboardHeader />

      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 w-72 rounded-xl bg-white dark:bg-[#181c23] shadow-xl border border-slate-100 dark:border-zinc-700 overflow-hidden">
          <div className="px-4 py-3 flex items-center gap-3">
            <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </span>
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-100">
              {toastMessage}
            </span>
          </div>
          <div className="h-1 bg-emerald-500 w-3/4" />
        </div>
      )}

      <main className="flex-1 max-w-[1260px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-7">
        {/* Centered Search Input Pill */}
        <div className="flex justify-center">
          <div className="relative w-full max-w-[520px]">
            <input
              type="text"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              maxLength={150}
              placeholder="Search questions by title, #ID, or keyword..."
              aria-label="Search questions"
              autoFocus
              className="w-full rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#181c23] pl-5 pr-16 py-2.5 text-sm text-slate-700 dark:text-zinc-100 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:border-[#4bd5cc]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => handleQueryChange('')}
                className="absolute right-10 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <Search className="w-4 h-4 text-[#4bd5cc] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* 4-Column Single-Select Task Radio Matrix */}
        <SearchModuleSelector
          columns={columns}
          selectedTaskKey={activeTaskKey}
          onSelectTask={handleSelectTask}
        />

        {/* Paginated Filtered Question Cards */}
        <SearchQuestionResultsList
          questions={current?.items}
          taskMeta={taskMeta}
          loading={loading}
          hasMore={current?.hasMore}
          error={current?.error}
          bookmarkedIds={bookmarkedIds}
          onToggleBookmark={handleToggleBookmark}
          onSelectQuestion={handleOpenQuestion}
          onViewMore={() => setPagination({ key: searchKey, page: page + 1 })}
          onShowLess={() => {
            setPagination(null);
            setResult((previous) => ({ ...previous, items: previous.items.slice(0, PAGE_STEP), hasMore: true }));
          }}
          onRetry={() => {
            setPagination(null);
            setRequestVersion((previous) => previous + 1);
          }}
        />

        {/* Bottom Missing Question CTA */}
        <div className="flex justify-center pb-2">
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="rounded-lg bg-[#4bd5cc] hover:bg-[#32b9b0] px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-2xs transition cursor-pointer"
          >
            Can&apos;t Find? Report New Question
          </button>
        </div>
      </main>

      {reportModalOpen && (
        <ReportMissingQuestionModal
          defaultTaskTitle={taskMeta.title}
          onClose={() => setReportModalOpen(false)}
          onSubmitted={handleReportSubmitted}
        />
      )}

      <PTEDashboardTealFooter />
    </div>
  );
}
