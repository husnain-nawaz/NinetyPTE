import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownUp,
  ArrowLeftRight,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  X,
} from 'lucide-react';
import QuestionDifficultyBadge from './QuestionDifficultyBadge';
import { formatQuestionReference } from '../../backend/shared/questionReference.js';
import { getOptionalQuestionMediaTypes } from '../../backend/modules/question-bank/questionVisuals.js';
import { Shimmer } from '../../frontend/src/components/common/LoadingSkeleton';
import { fetchPracticeContent, fetchPracticePage, fetchPracticeReferences, loadPracticeUntilReady } from './services/practiceApi';

const PAGE_SIZE = 10;
const drawerHandleClass = 'h-14 w-11 place-items-center rounded-l-full border-r-4 border-theme-primary bg-theme-secondary text-theme-on-secondary shadow-md transition-colors hover:bg-theme-secondary-hover hover:text-theme-on-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-[-5px] sm:h-16 sm:w-12';

function visiblePageNumbers(page, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 'later', total];
  if (page >= total - 3) return [1, 'earlier', total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'earlier', page - 1, page, page + 1, 'later', total];
}

function downloadTaskMaterial(taskMeta, questions, total, content) {
  const lines = [
    `NinetyPTE Question Bank — ${taskMeta.title} (${taskMeta.code})`,
    `Total Listed Questions: ${total}`,
    '',
    ...questions.map(
      (q, i) => {
        const snippet = content.get(q.id) || q.contentSnippet;
        return `${i + 1}. ${formatQuestionReference(q)} — ${q.title}${q.difficulty ? ` [${q.difficulty}]` : ''} (Appeared ${q.appearedCount}x)${snippet ? ` :: ${snippet}` : ''}`;
      }
    ),
  ].join('\n');

  const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${taskMeta.slug}-practice-material.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Shared slide-out Question Browser right sidebar rendered across all practice tasks
 * for both PTE Academic and PTE Core.
 */
export default function QuestionBankSidebarDrawer({
  isOpen,
  onOpen,
  onClose,
  taskMeta,
  track,
  catalogRevision,
  appearanceRevision,
  questionsById,
  practicedCount,
  practiceOverrides,
  practiceReset,
  activeQuestionId,
  onPageLoaded,
  onSelectQuestion,
  onToggleBookmark,
  onOpenAppearances,
  onResetPractice,
}) {
  const drawerId = useId();
  const pageInputId = useId();
  const scrollRef = useRef(null);
  const paginationRef = useRef(null);
  const [practiceStatus, setPracticeStatus] = useState('all'); // 'all' | 'practiced' | 'not_practiced'
  const [displayContent, setDisplayContent] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [showContinueBanner, setShowContinueBanner] = useState(true);
  const [predictionOnly, setPredictionOnly] = useState(false);
  const [bookmarkFilter, setBookmarkFilter] = useState('all'); // 'all' | 'bookmarked' | 'unbookmarked'
  const [levelFilter, setLevelFilter] = useState('all'); // 'all' | 'Easy' | 'Medium' | 'Difficult'
  const [priorityFilter, setPriorityFilter] = useState('all'); // 'all' | 'new' | 'new_prediction'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [questionTypeFilter, setQuestionTypeFilter] = useState('all');
  const [bookmarkMenuOpen, setBookmarkMenuOpen] = useState(false);
  const [levelMenuOpen, setLevelMenuOpen] = useState(false);
  const [priorityMenuOpen, setPriorityMenuOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [questionTypeMenuOpen, setQuestionTypeMenuOpen] = useState(false);
  const [sortMode, setSortMode] = useState('newest'); // 'newest' | 'oldest' | 'appeared'
  const [currentPage, setCurrentPage] = useState(1);
  const [goToPageInput, setGoToPageInput] = useState(null);
  const [settledSearch, setSettledSearch] = useState('');
  const [pageResult, setPageResult] = useState(null);
  const [continueQuestion, setContinueQuestion] = useState(null);
  const [preview, setPreview] = useState(null);
  const [downloadStatus, setDownloadStatus] = useState('');
  const scope = useMemo(() => ({ track, skill: taskMeta.skill, taskSlug: taskMeta.slug }), [track, taskMeta.skill, taskMeta.slug]);
  const searchQuery = searchInput.trim().replace(/^#/, '').toLowerCase();
  const isSearching = Boolean(searchQuery && searchQuery !== settledSearch);

  useEffect(() => {
    if (!isSearching) return;
    const timer = setTimeout(() => setSettledSearch(searchQuery), 220);
    return () => clearTimeout(timer);
  }, [isSearching, searchQuery]);

  const continueId = taskMeta.continueItem?.id;
  const hasContinueResult = continueQuestion?.requestedRevision === catalogRevision || continueQuestion?.revision === catalogRevision;
  const visibleContinueQuestion = hasContinueResult ? continueQuestion?.question : null;
  useEffect(() => {
    if (!isOpen || !showContinueBanner || !continueId || hasContinueResult) return;
    const controller = new AbortController();
    fetchPracticeReferences({ ...scope, signal: controller.signal }, [String(continueId)]).then(({ rows, revision }) => {
      if (!controller.signal.aborted) {
        setContinueQuestion({ requestedRevision: catalogRevision, revision, question: rows.find(({ id }) => id === String(continueId)) });
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [scope, isOpen, showContinueBanner, continueId, catalogRevision, hasContinueResult]);

  const hasActiveFilter =
    practiceStatus !== 'all' ||
    predictionOnly ||
    bookmarkFilter !== 'all' ||
    levelFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all' ||
    questionTypeFilter !== 'all' ||
    Boolean(searchInput.trim());

  const questionFlags = Object.entries(questionsById);
  const mediaTypes = getOptionalQuestionMediaTypes(scope.skill, scope.taskSlug);
  const mediaKind = Object.keys(mediaTypes ?? {}).find((kind) => mediaTypes[kind] === questionTypeFilter);
  const filterByPractice = practiceStatus !== 'all';
  const pageKey = JSON.stringify({
    page: currentPage,
    pageSize: PAGE_SIZE,
    sort: sortMode,
    difficulty: levelFilter === 'all' ? '' : levelFilter === 'Difficult' ? 'hard' : levelFilter.toLowerCase(),
    mediaKind: mediaKind ?? '',
    category: categoryFilter === 'all' ? '' : categoryFilter,
    query: searchQuery,
    prediction: predictionOnly || priorityFilter === 'new_prediction',
    bookmarkStatus: bookmarkFilter === 'all' ? '' : bookmarkFilter,
    bookmarkCodes: bookmarkFilter === 'all' ? [] : questionFlags.filter(([, flags]) => flags.bookmarked).map(([id]) => id),
    practiceStatus: filterByPractice ? practiceStatus : '',
    practiceOverrides: filterByPractice ? practiceOverrides : [],
    practiceReset,
  });
  const pageIsSettled = pageResult?.key === pageKey &&
    pageResult.appearanceRevision === appearanceRevision &&
    (pageResult.requestedRevision === catalogRevision || pageResult.data?.revision === catalogRevision);
  const isLoading = isSearching || !pageIsSettled;
  const page = isLoading ? null : pageResult.data;
  const displayTotalPages = pageResult?.totalPages ?? 1;
  const safePage = page?.page ?? Math.min(currentPage, displayTotalPages);
  const jumpValue = goToPageInput ?? String(safePage);
  const jumpPage = /^\d+$/.test(jumpValue.trim()) ? Number(jumpValue) : NaN;
  const canJump = displayTotalPages > 1 && Number.isSafeInteger(jumpPage);
  const pageRows = page?.rows ?? [];

  useEffect(() => {
    if (!isOpen || isSearching || pageIsSettled) return;
    const controller = new AbortController();
    setPageResult((previous) => previous ? { totalPages: previous.totalPages } : null);
    const pageOptions = JSON.parse(pageKey);
    loadPracticeUntilReady((refresh) => fetchPracticePage({ ...scope, signal: controller.signal }, { ...pageOptions, refresh }), controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setPageResult({ key: pageKey, requestedRevision: catalogRevision, appearanceRevision, data, totalPages: data.totalPages });
        onPageLoaded(data.revision);
      }
    });
    return () => controller.abort();
  }, [isOpen, isSearching, pageIsSettled, pageKey, catalogRevision, appearanceRevision, scope, onPageLoaded]);

  const previewKey = JSON.stringify([page?.revision, pageRows.map(({ id }) => id)]);
  const visiblePreview = preview?.key === previewKey ? preview : null;

  useEffect(() => {
    if (!isOpen || !displayContent || isLoading || preview?.key === previewKey) return;
    const [, codes] = JSON.parse(previewKey);
    if (!codes.length) return;
    const controller = new AbortController();
    loadPracticeUntilReady(() => fetchPracticeContent({ ...scope, signal: controller.signal }, codes), controller.signal).then((content) => {
      if (!controller.signal.aborted) setPreview({ key: previewKey, content });
    });
    return () => controller.abort();
  }, [isOpen, displayContent, isLoading, scope, previewKey, preview?.key]);

  async function handleDownload() {
    setDownloadStatus('loading');
    try {
      const { rows, total } = await fetchPracticePage(scope, { ...JSON.parse(pageKey), page: 1, pageSize: 40 });
      const questions = rows.map((row) => ({ ...row, ...questionsById[row.id] }));
      const content = questions.length ? await fetchPracticeContent(scope, questions.map(({ id }) => id)) : new Map();
      downloadTaskMaterial(taskMeta, questions, total, content);
      setDownloadStatus('');
    } catch {
      setDownloadStatus('failed');
    }
  }

  const sortLabel =
    sortMode === 'newest' ? 'New to old' : sortMode === 'oldest' ? 'Old to new' : 'Most appeared';
  const goToPage = (pageNumber) => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setCurrentPage(pageNumber);
    setGoToPageInput(null);
  };
  const applyPageJump = () => {
    if (canJump) goToPage(Math.min(Math.max(1, jumpPage), displayTotalPages));
    else setGoToPageInput(null);
  };

  return (
    <>
      {!isOpen && (
        <button type="button" onClick={onOpen} aria-label="Open question bank" aria-expanded={false} aria-controls={drawerId}
          className={`${drawerHandleClass} fixed right-0 top-[26%] z-30 grid -translate-y-1/2 cursor-pointer`}>
          <ChevronsLeft aria-hidden="true" className="size-7" strokeWidth={1.75} />
        </button>
      )}
    <div
      inert={!isOpen}
      className={`fixed inset-0 z-50 flex justify-end overflow-x-clip transition-colors duration-300 motion-reduce:transition-none ${
        isOpen ? 'bg-slate-900/45 starting:bg-slate-900/0' : 'pointer-events-none bg-slate-900/0'
      }`}
      onClick={onClose}
    >
      <div
        id={drawerId}
        role="dialog"
        aria-modal={isOpen || undefined}
        aria-label={`${taskMeta.title} question bank`}
        className={`relative flex h-dvh max-h-full w-full flex-col bg-white shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none lg:w-[70%] ${
          isOpen ? 'translate-x-0 starting:translate-x-[calc(100%_+_4rem)]' : 'translate-x-[calc(100%_+_4rem)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Edge Toggle Handle */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse question sidebar"
          className={`${drawerHandleClass} absolute right-full top-[26%] z-10 hidden -translate-y-1/2 cursor-pointer lg:grid`}
        >
          <ChevronsRight aria-hidden="true" className="size-7" strokeWidth={1.75} />
        </button>

        <div
          ref={scrollRef}
          data-question-bank-scroll={isOpen || undefined}
          role="region"
          aria-label="Question bank content"
          tabIndex={0}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary"
        >
          <div className="relative z-30 bg-white [@media(min-height:42rem)]:sticky [@media(min-height:42rem)]:top-0">
            {/* Drawer Top Bar */}
            <div className="px-5 sm:px-6 pt-5 pb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-8 h-8 rounded-full bg-theme-primary text-theme-on-primary text-[11px] font-extrabold flex items-center justify-center shrink-0"
                >
                  {taskMeta.code}
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0c4a7e] truncate">
                  {taskMeta.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onResetPractice}
                  disabled={isLoading || !page || (!page.total && !hasActiveFilter)}
                  className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-50 transition cursor-pointer disabled:opacity-40"
                >
                  Reset Practice
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close drawer"
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 lg:hidden"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Status Checkboxes + Display Content Switch + Search + Download */}
            <div className="px-5 sm:px-6 pb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'practiced', label: 'Practiced' },
                  { id: 'not_practiced', label: 'Not Practiced' },
                ].map((opt) => (
                  <label key={opt.id} className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={practiceStatus === opt.id}
                      onChange={() => {
                        setPracticeStatus(opt.id);
                        goToPage(1);
                      }}
                      className="rounded border-slate-300 accent-theme-primary focus-visible:outline-theme-primary"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}

                {taskMeta.supportsDisplayContent && (
                  <div className="inline-flex items-center gap-2 pl-1">
                    <span className="text-[11px] font-bold text-slate-700">Display Content</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={displayContent}
                      aria-label="Display Content"
                      onClick={() => setDisplayContent((prev) => !prev)}
                      className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors cursor-pointer ${
                        displayContent ? 'bg-[#00b4c6]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                          displayContent ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={searchInput}
                    maxLength={150}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (!e.target.value.trim().replace(/^#/, '')) setSettledSearch('');
                      goToPage(1);
                    }}
                    placeholder="Content / Title / Number"
                    aria-label="Search practice questions"
                    className="w-44 sm:w-48 rounded-full border border-slate-200 bg-white pl-3.5 pr-9 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#00b4c6]"
                  />
                  <span className="absolute right-0.5 w-7 h-7 rounded-full bg-theme-primary text-theme-on-primary flex items-center justify-center pointer-events-none">
                    <Search className="w-3.5 h-3.5" />
                  </span>
                </div>

                {!taskMeta.hideDownloadButton && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={!page?.total || downloadStatus === 'loading'}
                    className="rounded-full bg-theme-primary text-theme-on-primary px-4 py-1.5 text-xs font-bold shadow-2xs transition cursor-pointer hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-50"
                  >
                    {downloadStatus === 'loading' ? 'Preparing download…' : downloadStatus === 'failed' ? 'Retry download' : 'Download Material'}
                  </button>
                )}
              </div>
            </div>

            {showContinueBanner && visibleContinueQuestion && (
              <div
                className="mx-5 sm:mx-6 mb-3 rounded-xl border border-theme-primary/30 bg-theme-accent-soft px-4 py-2.5 flex items-center justify-between gap-3 dark:bg-theme-primary/15"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectQuestion(visibleContinueQuestion);
                    onClose();
                  }}
                  className="flex flex-wrap items-center gap-2 text-left text-xs cursor-pointer"
                >
                  <span className="text-slate-500 font-medium">Continue from</span>
                  <span className="text-slate-300">|</span>
                  <span
                    className="font-bold text-theme-secondary dark:text-theme-dark-accent"
                  >
                    {formatQuestionReference(visibleContinueQuestion)} {visibleContinueQuestion.title}
                  </span>
                  <span className="text-slate-400">Click to continue the previous practice list</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowContinueBanner(false)}
                  aria-label="Dismiss continue banner"
                  className={`w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0 cursor-pointer ${
                    taskMeta.skill === 'reading'
                      ? 'bg-[#4ade80] hover:bg-[#22c55e]'
                      : taskMeta.skill === 'listening'
                        ? 'bg-[#38bdf8] hover:bg-[#0284c7]'
                        : 'bg-[#fb923c] hover:bg-[#ea580c]'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Secondary Filter Tabs & Sort Bar */}
            <div className="px-5 sm:px-6 pb-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setPracticeStatus('all');
                    setPredictionOnly(false);
                    setBookmarkFilter('all');
                    setLevelFilter('all');
                    setPriorityFilter('all');
                    setCategoryFilter('all');
                    setQuestionTypeFilter('all');
                    setSearchInput('');
                    goToPage(1);
                  }}
                  className={`font-semibold pb-0.5 cursor-pointer ${
                    !hasActiveFilter ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-600 hover:text-theme-primary dark:hover:text-theme-dark-accent'
                  }`}
                >
                  All
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPredictionOnly((prev) => !prev);
                    goToPage(1);
                  }}
                  className={`font-semibold pb-0.5 cursor-pointer ${
                    predictionOnly ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-700 hover:text-theme-primary dark:hover:text-theme-dark-accent'
                  }`}
                >
                  Prediction
                </button>

                {/* Bookmark Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setBookmarkMenuOpen((prev) => !prev);
                      setLevelMenuOpen(false);
                      setPriorityMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                      bookmarkFilter !== 'all' ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-700 hover:text-theme-primary dark:hover:text-theme-dark-accent'
                    }`}
                  >
                    <span>Bookmark</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  {bookmarkMenuOpen && (
                    <div className="absolute left-0 top-full mt-1.5 w-36 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-20">
                      {[
                        { id: 'all', label: 'All Items' },
                        { id: 'bookmarked', label: 'Bookmarked' },
                        { id: 'unbookmarked', label: 'Not Bookmarked' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setBookmarkFilter(opt.id);
                            setBookmarkMenuOpen(false);
                            goToPage(1);
                          }}
                          className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                            bookmarkFilter === opt.id ? 'text-theme-primary dark:text-theme-dark-accent font-bold' : 'text-slate-600'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Level Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setLevelMenuOpen((prev) => !prev);
                      setBookmarkMenuOpen(false);
                      setPriorityMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                      levelFilter !== 'all' ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-700 hover:text-theme-primary dark:hover:text-theme-dark-accent'
                    }`}
                  >
                    <span>{levelFilter === 'all' ? 'Level' : levelFilter}</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  {levelMenuOpen && (
                    <div className="absolute left-0 top-full mt-1.5 w-32 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-20">
                      {['all', 'Easy', 'Medium', 'Difficult'].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => {
                            setLevelFilter(lvl);
                            setLevelMenuOpen(false);
                            goToPage(1);
                          }}
                          className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                            levelFilter === lvl ? 'text-theme-primary dark:text-theme-dark-accent font-bold' : 'text-slate-600'
                          }`}
                        >
                          {lvl === 'all' ? 'All Levels' : lvl}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {Array.isArray(taskMeta.questionTypeOptions) && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setQuestionTypeMenuOpen((prev) => !prev);
                        setLevelMenuOpen(false);
                        setBookmarkMenuOpen(false);
                        setCategoryMenuOpen(false);
                        setPriorityMenuOpen(false);
                      }}
                      className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                        questionTypeFilter !== 'all' ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-700 hover:text-theme-primary dark:hover:text-theme-dark-accent'
                      }`}
                    >
                      <span>{questionTypeFilter === 'all' ? 'Question Type' : questionTypeFilter}</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {questionTypeMenuOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-36 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-20">
                        {['all', ...taskMeta.questionTypeOptions].map((qType) => (
                          <button
                            key={qType}
                            type="button"
                            onClick={() => {
                              setQuestionTypeFilter(qType);
                              setQuestionTypeMenuOpen(false);
                              goToPage(1);
                            }}
                            className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                              questionTypeFilter === qType ? 'text-theme-primary dark:text-theme-dark-accent font-bold' : 'text-slate-600'
                            }`}
                          >
                            {qType === 'all' ? 'All Types' : qType}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {Array.isArray(taskMeta.categoryOptions) && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryMenuOpen((prev) => !prev);
                        setLevelMenuOpen(false);
                        setBookmarkMenuOpen(false);
                        setPriorityMenuOpen(false);
                      }}
                      className="inline-flex items-center justify-between gap-2 min-w-[76px] rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-[#0c4a7e] hover:border-[#00b4c6] cursor-pointer"
                    >
                      <span>{categoryFilter === 'all' ? 'All' : categoryFilter}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    {categoryMenuOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-40 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-20">
                        {['all', ...taskMeta.categoryOptions].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setCategoryFilter(cat);
                              setCategoryMenuOpen(false);
                              goToPage(1);
                            }}
                            className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                              categoryFilter === cat ? 'text-theme-primary dark:text-theme-dark-accent font-bold' : 'text-slate-600'
                            }`}
                          >
                            {cat === 'all' ? 'All Categories' : cat}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {taskMeta.supportsPriorityFilter && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setPriorityMenuOpen((prev) => !prev);
                        setLevelMenuOpen(false);
                        setBookmarkMenuOpen(false);
                        setCategoryMenuOpen(false);
                      }}
                      title="Filter New / Prediction items"
                      aria-label="Filter New items"
                      className={`inline-flex items-center gap-0.5 p-1 rounded hover:bg-slate-100 cursor-pointer ${
                        priorityFilter !== 'all' ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-400'
                      }`}
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                      <ChevronDown className="w-3 h-3" />
                    </button>

                    {priorityMenuOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-36 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-20">
                        {[
                          { id: 'all', label: 'All Updates' },
                          { id: 'new', label: 'New Only' },
                          { id: 'new_prediction', label: 'New Prediction' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPriorityFilter(opt.id);
                              setPriorityMenuOpen(false);
                              goToPage(1);
                            }}
                            className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                              priorityFilter === opt.id ? 'text-theme-primary dark:text-theme-dark-accent font-bold' : 'text-slate-600'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setSortMode((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
                  title="Toggle New / Old order"
                  aria-label="Toggle question sort order"
                  className={`p-1 rounded hover:bg-slate-100 cursor-pointer ${
                    sortMode !== 'appeared' ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-400'
                  }`}
                >
                  <ArrowDownUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode('appeared')}
                  title="Sort by most appeared"
                  aria-label="Sort by appearance count"
                  className={`p-1 rounded hover:bg-slate-100 cursor-pointer ${
                    sortMode === 'appeared' ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-slate-400'
                  }`}
                >
                  <Activity className="w-4 h-4" />
                </button>

                <div className="text-right leading-tight">
                  <p className="min-h-4 font-extrabold text-[#0c4a7e] text-xs">
                    {isLoading ? <span role="status" className="sr-only">Loading questions…</span> : page && `${page.total} Questions`}
                  </p>
                  <p className="text-[10.5px] text-slate-400">({sortLabel})</p>
                </div>
              </div>
            </div>

          </div>

          {/* Question List */}
          <div key={safePage} aria-busy={isLoading} className="space-y-2.5 px-5 py-3 sm:px-6">
            {isLoading ? (
              <div aria-hidden="true" className="space-y-2.5">
                {Array.from({ length: PAGE_SIZE }, (_, row) => (
                  <div key={row} style={{ '--practice-row-delay': `${row * -70}ms` }}
                    className="practice-drawer-skeleton relative flex min-h-11 flex-wrap items-center justify-between gap-2.5 overflow-hidden rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                    <div className="flex w-full items-center gap-3 sm:w-1/2">
                      <span className="h-2.5 w-12 rounded bg-slate-200/80 dark:bg-zinc-700" />
                      <span className="h-3 w-2/5 rounded bg-slate-200/80 dark:bg-zinc-700" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-14 rounded bg-slate-200/80 dark:bg-zinc-700" />
                      <span className="h-4 w-16 rounded bg-slate-200/80 dark:bg-zinc-700" />
                    </div>
                  </div>
                ))}
              </div>
            ) : pageRows.length > 0 ? (
              pageRows.map((row) => {
                const q = { ...row, ...questionsById[row.id], practicedCount: practicedCount(row.id, row.practicedCount) };
                const isSelected = activeQuestionId === q.id;
                const snippet = visiblePreview?.content?.get(q.id) || q.contentSnippet;
                return (
                  <div
                    key={q.id}
                    onClick={() => {
                      onSelectQuestion(q);
                      onClose();
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSelectQuestion(q);
                        onClose();
                      }
                    }}
                    className={`rounded-xl border px-4 py-2.5 cursor-pointer transition-colors space-y-1.5 ${
                      isSelected
                        ? 'border-theme-primary bg-theme-accent-soft dark:bg-theme-primary/15'
                        : 'border-slate-200/80 bg-white hover:border-[#00b4c6]/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-bold text-theme-primary dark:text-theme-dark-accent shrink-0">{formatQuestionReference(q)}</span>
                        <span className="text-xs sm:text-[13px] font-semibold text-slate-700 truncate">
                          {q.title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 text-[10.5px] font-semibold">
                        <QuestionDifficultyBadge difficulty={q.difficulty} />

                        {q.isNew && (
                          <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[#0c4a7e]">
                            New
                          </span>
                        )}

                        {q.newPrediction && (
                          <span className="rounded border border-cyan-200 bg-cyan-50/40 px-2 py-0.5 text-[#0c4a7e]">
                            New Prediction
                          </span>
                        )}

                        {q.prediction && (
                          <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[#0c4a7e]">
                            Prediction
                          </span>
                        )}

                        {q.practicedCount > 0 && (
                          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-600">
                            Practiced ({q.practicedCount})
                          </span>
                        )}

                        <button type="button"
                          onClick={(event) => { event.stopPropagation(); onOpenAppearances(q); }}
                          className="min-h-7 cursor-pointer rounded border border-cyan-200 bg-cyan-50/40 px-2 py-0.5 text-theme-primary hover:bg-cyan-100 dark:text-theme-dark-accent">
                          Appeared ({q.appearedCount})
                        </button>

                        <button
                          type="button"
                          aria-label={q.bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleBookmark(q.id);
                          }}
                          className="p-1 rounded text-theme-primary dark:text-theme-dark-accent hover:bg-cyan-50 cursor-pointer"
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${q.bookmarked ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {displayContent && !visiblePreview && <Shimmer className="h-2.5 w-2/3" />}
                    {displayContent && visiblePreview?.content && snippet && (
                      <p className="text-[11px] text-slate-500 pl-1 border-l-2 border-[#00b4c6]/40">
                        {snippet}
                      </p>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-xs text-slate-500" role="status">
                {hasActiveFilter ? (
                  'No practice questions match your selected filters.'
                ) : (
                  'No questions have been added for this task yet.'
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Pagination */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs sm:px-6 sm:py-4">
          <nav ref={paginationRef} aria-label="Question bank pages" className="flex items-center gap-0.5 sm:gap-1.5">
            <button
              type="button"
              disabled={safePage === 1}
              onClick={() => goToPage(safePage - 1)}
              aria-label="Previous page"
              className="p-1.5 rounded text-slate-400 hover:text-theme-secondary dark:hover:text-theme-dark-accent disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {visiblePageNumbers(safePage, displayTotalPages).map((pageNum) => {
              if (typeof pageNum !== 'number') {
                return <span key={pageNum} aria-hidden="true" className="px-1 text-slate-400">…</span>;
              }
              const isActive = safePage === pageNum;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => goToPage(pageNum)}
                  aria-label={`Page ${pageNum}`}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-w-6 h-7 rounded-md px-0.5 font-bold transition cursor-pointer sm:min-w-7 sm:px-1 ${
                    isActive
                      ? 'bg-theme-primary text-theme-on-primary shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}

            <button
              type="button"
              disabled={safePage >= displayTotalPages}
              onClick={() => goToPage(safePage + 1)}
              aria-label="Next page"
              className="p-1.5 rounded text-slate-500 hover:text-theme-secondary dark:hover:text-theme-dark-accent disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </nav>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyPageJump();
            }}
            className="flex items-center gap-2 text-xs text-slate-500 font-semibold"
          >
            <label htmlFor={pageInputId}>Page</label>
            <input
              id={pageInputId}
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              value={jumpValue}
              onChange={(e) => setGoToPageInput(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                applyPageJump();
              }}
              onBlur={(e) => {
                if (goToPageInput === null) return;
                if (paginationRef.current?.contains(e.relatedTarget)) setGoToPageInput(null);
                else applyPageJump();
              }}
              aria-label="Go to page number"
              className="w-14 rounded-lg border border-slate-200 px-2.5 py-1 text-center text-slate-700 focus:outline-none focus:border-theme-primary dark:border-(--theme-dark-border) dark:bg-zinc-900 dark:text-zinc-200 dark:focus:border-theme-primary"
            />
            <span>/ {displayTotalPages}</span>
          </form>
        </div>
      </div>
    </div>
    </>
  );
}
