import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  BarChart3,
  Bookmark,
  Calendar,
  ChevronDown,
  Clock,
  FileText,
  Gift,
  Monitor,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import PTEDashboardHeader from '../shared/PTEDashboardHeader';
import PTEDashboardTealFooter from '../shared/PTEDashboardTealFooter';
import { usePortal } from '../shared/portalContext';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { notify } from '../../frontend/src/notifications';
import { MOCK_DIFFICULTY_LABELS, MOCK_SKILLS } from '../../backend/shared/mockTestPlans.js';
import PublishedMockExam from './exam-runner/PublishedMockExam';
import { mockExamRequest, readManagedResume } from './managedMockApi';
import { MockActionToast } from './MockReportIssueModal';
import {
  MockCatalogAttempts, MockCatalogBadges, MockCatalogCard, MockCatalogCreate, MockCatalogHeading,
  MockCatalogPagination, MockCatalogQuestionCount, MockCatalogSearch, MockCatalogSurface, MockCatalogToolbar,
} from './MockCatalogUI';
import {
  CreateCustomMockModal,
  ModuleTabsBar,
  ScoreEmptyState,
} from './MockTestSharedUI';
import {
  ConfirmStartNewMockModal,
  MockTestExamShell,
  clearInProgressMock,
  createMockSession,
  getSessionProgressPercent,
  readInProgressMock,
  saveInProgressMock,
} from './exam-runner';
import {
  appendCustomMock,
  appendMockAttempt,
  clearMockAttempts,
  deleteMockAttempt,
  getMockTestsDataset,
  MOCK_DIFFICULTY_FILTERS,
  MOCK_TEST_MODES,
  readCustomMocks,
  readMockAttempts,
  readMockBookmarks,
  saveMockBookmarks,
  SECTION_TABS,
} from './mockTestsData';

const PAGE_SIZE = 19;

const getAttemptsCount = (item, attemptsCountMap) =>
  (item?.attempts || 0) + (attemptsCountMap[item?.id] || 0);

function MockProgressRing({ percent, darkMode = false }) {
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.max(0, Math.min(100, percent)) / 100) * circumference;

  return (
    <div
      className={`relative w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${
        darkMode ? 'bg-[#1e2430]' : 'bg-[#eef3f8]/70'
      }`}
    >
      <svg className="w-9 h-9 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke={darkMode ? '#2c3442' : '#dce4ef'}
          strokeWidth="3.5"
        />
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke={darkMode ? '#38bdf8' : '#0b4a7b'}
          strokeWidth="3.5"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </svg>
      <span className={`absolute text-[9px] font-extrabold ${darkMode ? 'text-sky-400' : 'text-[#0b4a7b]'}`}>
        {percent}%
      </span>
    </div>
  );
}

function StudentMockCard({
  item, attemptsCount, inProgressPercent, bookmarked, onStart, onToggleBookmark, darkMode, featured,
}) {
  const isResumable = item.isManaged ? inProgressPercent !== null : inProgressPercent !== null || attemptsCount > 0;
  const ButtonIcon = isResumable ? RotateCcw : Play;

  return <MockCatalogCard kind={featured ? 'free' : undefined} icon={featured ? Gift : undefined}
    number={item.catalogNumber} title={item.title} darkMode={darkMode}
    metadata={<>
      <MockCatalogQuestionCount count={item.questions} />
      {item.isManaged && item.mode !== 'sectional' && <span>{item.durationMinutes} min</span>}
      <MockCatalogAttempts count={attemptsCount} />
    </>}
    actions={<>
      <MockCatalogBadges track={item.trackLabel} difficulty={item.isTimedBadge ? undefined : item.difficulty} timed={item.isTimedBadge} />
      {inProgressPercent !== null && <MockProgressRing percent={inProgressPercent} darkMode={darkMode} />}
      <button type="button" onClick={() => onStart(item)}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${darkMode
          ? 'border-zinc-700 bg-[#14171c] text-zinc-200 hover:border-[#3dc8c1]'
          : 'border-slate-200 bg-white text-[#0b4a7b] hover:border-[#0b4a7b] hover:bg-slate-50'}`}>
        <ButtonIcon className="size-3" aria-hidden="true" />
        <span>{isResumable ? 'Resume' : item.isManaged && attemptsCount ? 'Retake' : 'Start'}</span>
      </button>
      <button type="button" onClick={() => onToggleBookmark(item.id)}
        aria-label={bookmarked ? `Remove bookmark for ${item.title}` : `Bookmark ${item.title}`}
        className={`cursor-pointer rounded-md p-1 transition ${bookmarked ? 'text-[#1ea7a1]' : 'text-slate-400 hover:text-slate-600'}`}>
        <Bookmark className="size-4" fill={bookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    </>} />;
}

/**
 * In-portal Mock Tests page supporting Full Mock Tests, Sectional Mock Tests,
 * Timed Sectional Mock Tests, and the Mock Test -> Scores results view
 * for both PTE Academic (/v1/mock-test/...) and PTE Core (/v1/core/mock-test/...).
 */
export default function PortalMockTestsPage({
  syncCoreMode = false,
  initialTopTab = 'mock-test',
  initialMode = 'full',
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { portalMode, setPortalMode, portalDarkMode: darkMode } = usePortal();
  const isCoreMode = portalMode === 'core' || syncCoreMode;
  const activeTrack = isCoreMode ? 'core' : 'academic';

  useEffect(() => {
    if (syncCoreMode) {
      setPortalMode('core');
    }
  }, [syncCoreMode, setPortalMode]);

  const dataset = useMemo(() => getMockTestsDataset(activeTrack), [activeTrack]);

  const topTab = initialTopTab;
  const mode = initialMode;
  const [activeSkill, setActiveSkill] = useState('Speaking');
  const [scoreMode, setScoreMode] = useState('full');
  const [activeScoreSkill, setActiveScoreSkill] = useState('Speaking');

  const [predictionOnly, setPredictionOnly] = useState(false);
  const [presetOnly, setPresetOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterValue, setFilterValue] = useState('All');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [pageByScope, setPageByScope] = useState({});

  const [bookmarkedIds, setBookmarkedIds] = useState(readMockBookmarks);
  const [attemptsStore, setAttemptsStore] = useState(() => ({
    academic: readMockAttempts('academic'),
    core: readMockAttempts('core'),
  }));
  const [customMocksStore, setCustomMocksStore] = useState(() => ({
    academic: readCustomMocks('academic'),
    core: readCustomMocks('core'),
  }));

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [inProgressStore, setInProgressStore] = useState(() => ({
    academic: readInProgressMock('academic'),
    core: readInProgressMock('core'),
  }));
  const [activeExamSession, setActiveExamSession] = useState(() =>
    location.state?.examAction === 'resume' ? readInProgressMock(activeTrack) : null
  );
  const [pendingNewTestItem, setPendingNewTestItem] = useState(null);
  const [pendingDeleteAttempt, setPendingDeleteAttempt] = useState(null);
  const [deletingAttempt, setDeletingAttempt] = useState(false);
  const [managedCatalog, setManagedCatalog] = useState({});
  const [catalogError, setCatalogError] = useState('');
  const [catalogRevision, refreshCatalog] = useState(0);
  const [managedExam, setManagedExam] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);

  const triggerToast = useCallback((msg) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMsg(msg);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 3200);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    []
  );

  useEffect(() => {
    const request = new AbortController();
    setCatalogError('');
    mockExamRequest(`/catalog?track=${activeTrack}`, { signal: request.signal }).then((items) => {
      if (!request.signal.aborted) setManagedCatalog((current) => ({ ...current, [activeTrack]: items }));
    }, () => {
      if (!request.signal.aborted) setCatalogError('Could not refresh published mocks.');
    });
    return () => request.abort();
  }, [activeTrack, catalogRevision]);

  useEffect(() => {
    if (topTab !== 'scores') return;
    const request = new AbortController();
    mockExamRequest(`/runs/history?track=${activeTrack}`, { signal: request.signal }).then((reports) => {
      if (!request.signal.aborted) setAttemptsStore((current) => ({
        ...current, [activeTrack]: [...reports, ...(current[activeTrack] ?? []).filter(({ isManaged }) => !isManaged)]
          .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)),
      }));
    }).catch(() => {});
    return () => request.abort();
  }, [activeTrack, topTab]);

  const inProgressSession = inProgressStore[activeTrack] || null;

  const pageScopeKey = `${activeTrack}:${mode}:${activeSkill}`;
  const currentPage = pageByScope[pageScopeKey] || 1;
  const setCurrentPage = (updater) => {
    setPageByScope((prev) => {
      const current = prev[pageScopeKey] || 1;
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, [pageScopeKey]: next };
    });
  };

  const attemptsByTrack = useMemo(
    () => attemptsStore[activeTrack] || [],
    [attemptsStore, activeTrack]
  );
  const customMocks = useMemo(
    () => customMocksStore[activeTrack] || [],
    [customMocksStore, activeTrack]
  );

  const attemptsCountMap = useMemo(() => {
    const counts = {};
    attemptsByTrack.forEach((entry) => {
      counts[entry.testId] = (counts[entry.testId] || 0) + 1;
    });
    return counts;
  }, [attemptsByTrack]);

  const managedResume = readManagedResume(activeTrack);
  const rawRows = useMemo(() => {
    const published = (managedCatalog[activeTrack] ?? []).filter((row) =>
      (row.mode === 'timed_sectional' ? 'timed' : row.mode) === mode &&
      (mode === 'full' || MOCK_SKILLS[row.skillSection] === activeSkill))
      .map((row, index) => ({
        ...row, id: row.blueprintCode, mode, questions: row.questionCount, catalogNumber: index + 1,
        skill: MOCK_SKILLS[row.skillSection], trackLabel: dataset.trackLabel,
        difficulty: MOCK_DIFFICULTY_LABELS[row.difficulty], isManaged: true, isPreset: true, isTimedBadge: mode === 'timed',
      }));
    if (mode === 'full') {
      return [...customMocks, ...(published.length ? published : dataset.fullTests)];
    }
    if (published.length) return published;
    if (mode === 'sectional') {
      return dataset.sectionalBySkill[activeSkill] || [];
    }
    return dataset.timedBySkill[activeSkill] || [];
  }, [mode, activeSkill, customMocks, dataset, activeTrack, managedCatalog]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawRows.filter((item) => {
      if (predictionOnly && !item.isPrediction) return false;
      if (presetOnly && !item.isPreset) return false;
      if (q && !item.title.toLowerCase().includes(q)) return false;

      if (filterValue === 'Easy' || filterValue === 'Medium' || filterValue === 'Difficult') {
        return item.difficulty === filterValue;
      }
      if (filterValue === 'Bookmark') return bookmarkedIds.includes(item.id);
      return true;
    });
  }, [rawRows, predictionOnly, presetOnly, searchQuery, filterValue, bookmarkedIds]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const visibleRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const scoreFilteredAttempts = useMemo(
    () =>
      attemptsByTrack.filter((item) => {
        if (item.mode !== scoreMode && !(scoreMode === 'sectional' && item.mode === 'timed')) return false;
        if (scoreMode !== 'full') return item.skill === activeScoreSkill;
        return true;
      }),
    [attemptsByTrack, scoreMode, activeScoreSkill]
  );

  const handleSelectTopTab = (nextTopTab) => {
    navigate(nextTopTab === 'scores' ? dataset.routes.scores : dataset.routes[mode]);
  };

  const handleSelectMode = (nextMode) => {
    navigate(dataset.routes[nextMode]);
  };

  const handleResetFilters = () => {
    setPredictionOnly(false);
    setPresetOnly(true);
    setSearchQuery('');
    setFilterValue('All');
    setFilterMenuOpen(false);
    setCurrentPage(1);
  };

  const handleToggleBookmark = (id) => {
    setBookmarkedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      saveMockBookmarks(next);
      return next;
    });
  };

  const handleCreateCustomMock = (payload) => {
    const created = {
      id: `${activeTrack}-custom-${Date.now()}`,
      mode: 'full',
      title: payload.title,
      questions: payload.questions,
      attempts: 0,
      trackLabel: dataset.trackLabel,
      difficulty: payload.difficulty,
      durationMinutes: Math.round(payload.questions * 1.8),
      isPrediction: false,
      isPreset: true,
    };
    const next = appendCustomMock(activeTrack, created);
    setCustomMocksStore((prev) => ({ ...prev, [activeTrack]: next }));
    setCurrentPage(1);
  };

  const handleCompleteAttempt = (attempt) => {
    clearInProgressMock(activeTrack);
    setInProgressStore((prev) => ({ ...prev, [activeTrack]: null }));
    const next = appendMockAttempt(activeTrack, attempt);
    setAttemptsStore((prev) => ({ ...prev, [activeTrack]: next }));
  };

  const launchFreshMockSession = (testItem) => {
    const freshSession = createMockSession(testItem, isCoreMode);
    saveInProgressMock(activeTrack, freshSession);
    setInProgressStore((prev) => ({ ...prev, [activeTrack]: freshSession }));
    setPendingNewTestItem(null);
    setActiveExamSession(freshSession);
  };

  const handleRequestStartTest = (testItem) => {
    if (testItem.isManaged) {
      setManagedExam({ item: testItem, resume: managedResume?.item?.id === testItem.id ? managedResume : null });
      return;
    }
    if (inProgressSession && inProgressSession.testId === testItem.id) {
      setActiveExamSession(inProgressSession);
      return;
    }

    if (inProgressSession && inProgressSession.testId !== testItem.id) {
      setPendingNewTestItem(testItem);
      return;
    }

    launchFreshMockSession(testItem);
  };

  const handleManagedReport = useCallback((report) => {
    setAttemptsStore((previous) => ({ ...previous, [activeTrack]: [
      report, ...(previous[activeTrack] || []).filter((entry) => entry.id !== report.id),
    ] }));
  }, [activeTrack]);

  async function handleDeleteAttempt() {
    if (!pendingDeleteAttempt) return;
    setDeletingAttempt(true);
    try {
      if (pendingDeleteAttempt.isManaged) {
        await mockExamRequest(`/attempts/${pendingDeleteAttempt.id.replace(/^managed-/, '')}`, { method: 'DELETE' });
      }
      deleteMockAttempt(activeTrack, pendingDeleteAttempt.id);
      setAttemptsStore((previous) => ({
        ...previous, [activeTrack]: (previous[activeTrack] ?? []).filter(({ id }) => id !== pendingDeleteAttempt.id),
      }));
      setPendingDeleteAttempt(null);
      notify.deleted('Deleted mock test score record.');
      triggerToast('Record removed successfully!');
    } catch (error) {
      triggerToast(error.message);
    } finally {
      setDeletingAttempt(false);
    }
  }

  const handlePersistExamSession = useCallback(
    (updatedSession) => {
      saveInProgressMock(activeTrack, updatedSession);
    },
    [activeTrack]
  );

  const handleSaveAndExitExam = (savedSession) => {
    if (savedSession) {
      saveInProgressMock(activeTrack, savedSession);
      setInProgressStore((prev) => ({ ...prev, [activeTrack]: savedSession }));
    }
    setActiveExamSession(null);
  };

  const freeTestAttempts = getAttemptsCount(dataset.freeFullTest, attemptsCountMap);
  const freeInProgressPercent =
    inProgressSession?.testId === dataset.freeFullTest.id
      ? getSessionProgressPercent(inProgressSession)
      : null;

  return (
    <div
      className={`min-h-screen flex flex-col font-sans transition-colors ${
        darkMode ? 'bg-[#0a0c0e] text-zinc-200' : 'bg-[#f8fbfd] text-slate-800'
      }`}
    >
      <PTEDashboardHeader />

      <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
        <MockCatalogHeading darkMode={darkMode} />

        {/* Top Segmented Tabs + Score History Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className={`inline-flex rounded-xl border overflow-hidden shadow-2xs ${
              darkMode ? 'border-zinc-700 bg-[#14171c]' : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectTopTab('mock-test')}
              className={`min-w-[140px] px-6 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                topTab === 'mock-test'
                  ? 'bg-[#3dc8c1] text-white'
                  : darkMode
                    ? 'bg-transparent text-zinc-300 hover:bg-zinc-800'
                    : 'bg-white text-[#0b4a7b] hover:bg-slate-50'
              }`}
            >
              Mock Test
            </button>
            <button
              type="button"
              onClick={() => handleSelectTopTab('scores')}
              className={`min-w-[140px] px-6 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                topTab === 'scores'
                  ? 'bg-[#3dc8c1] text-white'
                  : darkMode
                    ? 'bg-transparent text-zinc-300 hover:bg-zinc-800'
                    : 'bg-white text-[#0b4a7b] hover:bg-slate-50'
              }`}
            >
              Scores
            </button>
          </div>

          <Link
            to={dataset.routes.history}
            className="inline-flex items-center gap-2 rounded-full bg-[#0b4a7b] hover:bg-[#08385f] px-4 py-2 text-xs font-bold text-white shadow-2xs transition"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Score History</span>
          </Link>
        </div>

        {topTab === 'mock-test' ? (
          <MockCatalogSurface darkMode={darkMode}>
            <MockCatalogToolbar mode={mode} darkMode={darkMode} onSelectMode={handleSelectMode}>
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <label
                  className={`inline-flex items-center gap-1.5 cursor-pointer ${
                    darkMode ? 'text-zinc-300' : 'text-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={predictionOnly}
                    onChange={(e) => {
                      setPredictionOnly(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="rounded border-slate-300 accent-[#3dc8c1]"
                  />
                  <span>Prediction MT</span>
                </label>

                <label
                  className={`inline-flex items-center gap-1.5 cursor-pointer ${
                    darkMode ? 'text-zinc-300' : 'text-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={presetOnly}
                    onChange={(e) => {
                      setPresetOnly(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="rounded border-slate-300 accent-[#3dc8c1]"
                  />
                  <span>Preset MT</span>
                </label>

                <MockCatalogSearch darkMode={darkMode} value={searchQuery} onChange={(value) => {
                  setSearchQuery(value);
                  setCurrentPage(1);
                }} />

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setFilterMenuOpen((prev) => !prev)}
                    aria-haspopup="listbox"
                    aria-expanded={filterMenuOpen}
                    aria-label="Filter mock tests"
                    className={`min-w-[100px] inline-flex items-center justify-between gap-4 rounded-full border hover:border-[#00b4c6] px-4 py-1.5 text-xs font-medium focus:outline-none focus:border-[#00b4c6] cursor-pointer transition ${
                      darkMode
                        ? 'border-zinc-700 bg-[#14171c] text-zinc-200'
                        : 'border-slate-200 bg-white text-[#0b4a7b]'
                    }`}
                  >
                    <span>{filterValue}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                        filterMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {filterMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setFilterMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <div
                        role="listbox"
                        aria-label="Mock test filter options"
                        className={`absolute left-0 top-full mt-2 w-40 rounded-xl border shadow-lg divide-y overflow-hidden z-30 ${
                          darkMode
                            ? 'border-zinc-800 bg-[#181c23] divide-zinc-800'
                            : 'border-slate-100 bg-white divide-slate-100'
                        }`}
                      >
                        {MOCK_DIFFICULTY_FILTERS.map((opt) => {
                          const isSelected = filterValue === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setFilterValue(opt);
                                setCurrentPage(1);
                                setFilterMenuOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2.5 text-xs transition cursor-pointer ${
                                isSelected
                                  ? darkMode
                                    ? 'font-bold text-[#3dc8c1] bg-zinc-800/70'
                                    : 'font-bold text-[#0b4a7b] bg-slate-50/70'
                                  : darkMode
                                    ? 'font-medium text-zinc-300 hover:bg-zinc-800/50 hover:text-white'
                                    : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-[#0b4a7b]'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                {mode === 'full' && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      darkMode
                        ? 'border-zinc-700 bg-[#14171c] text-zinc-200 hover:border-[#3dc8c1]'
                        : 'border-[#0b4a7b]/40 bg-white text-[#0b4a7b] hover:border-[#0b4a7b]'
                    }`}
                  >
                    Reset
                  </button>
                )}
              </div>
            </MockCatalogToolbar>

            {mode === 'full' ? (
              <div className="space-y-3">
                <StudentMockCard item={dataset.freeFullTest} attemptsCount={freeTestAttempts}
                  inProgressPercent={freeInProgressPercent} bookmarked={bookmarkedIds.includes(dataset.freeFullTest.id)}
                  onStart={handleRequestStartTest} onToggleBookmark={handleToggleBookmark} darkMode={darkMode} featured />
                <MockCatalogCreate darkMode={darkMode} detail="Customize test length, section focus & difficulty as per your need."
                  range={dataset.customRangeLabel} onCreate={() => setCustomModalOpen(true)} />
                <h2 className={`text-sm font-extrabold pt-2 ${darkMode ? 'text-white' : 'text-[#0b4a7b]'}`}>
                  Mock Tests
                </h2>
              </div>
            ) : (
              <ModuleTabsBar
                tabs={SECTION_TABS}
                activeTab={activeSkill}
                onSelect={(skill) => {
                  setActiveSkill(skill);
                  setCurrentPage(1);
                }}
                showTimedInfo={mode === 'timed'}
                spreadTabs
                darkMode={darkMode}
              />
            )}

            {/* Filtered Mock Tests Rows */}
            {managedResume?.item && <button type="button" onClick={() => setManagedExam({ item: managedResume.item, resume: managedResume })}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 text-sm font-semibold text-cyan-800 dark:text-cyan-300">
              <RotateCcw aria-hidden="true" className="size-4" /> Open saved mock · {managedResume.item.title}
            </button>}
            {catalogError && <p role="status" className="text-xs text-rose-700 dark:text-rose-300">
              {catalogError} <button type="button" className="underline" onClick={() => refreshCatalog((value) => value + 1)}>Retry</button>
            </p>}
            {visibleRows.length > 0 ? (
              <div className="space-y-2.5">
                {visibleRows.map((item) => (
                  <StudentMockCard
                    key={item.id}
                    item={item}
                    attemptsCount={getAttemptsCount(item, attemptsCountMap)}
                    inProgressPercent={
                      managedResume?.item?.id === item.id && managedResume.id ? 0 :
                      inProgressSession?.testId === item.id
                        ? getSessionProgressPercent(inProgressSession)
                        : null
                    }
                    bookmarked={bookmarkedIds.includes(item.id)}
                    onStart={handleRequestStartTest}
                    onToggleBookmark={handleToggleBookmark}
                    darkMode={darkMode}
                  />
                ))}
              </div>
            ) : (
              <ScoreEmptyState
                message="No mock tests matched your selected filters. Try resetting filters above."
                darkMode={darkMode}
              />
            )}

            <MockCatalogPagination page={safePage} totalPages={totalPages} onChange={setCurrentPage} darkMode={darkMode} />
          </MockCatalogSurface>
        ) : (
          /* Mock Test -> Scores View (/mock-test-result-list) */
          <section
            className={`rounded-2xl border p-4 sm:p-6 shadow-2xs space-y-5 ${
              darkMode ? 'border-zinc-800 bg-[#14171c]' : 'border-slate-200/80 bg-white'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {MOCK_TEST_MODES.map((tab) => {
                  const isActive = scoreMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScoreMode(tab.id)}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                        isActive
                          ? 'bg-[#12738b] text-white shadow-2xs'
                          : darkMode
                            ? 'bg-[#1a1f28] text-zinc-300 hover:text-white'
                            : 'bg-white text-slate-600 hover:text-[#0b4a7b]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {scoreFilteredAttempts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearMockAttempts(activeTrack);
                    setAttemptsStore((prev) => ({ ...prev, [activeTrack]: (prev[activeTrack] || []).filter(({ isManaged }) => isManaged) }));
                  }}
                  className="text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                >
                  Clear Sample Records
                </button>
              )}
            </div>

            <div
              className={`rounded-xl border min-h-[340px] p-4 space-y-4 ${
                darkMode ? 'border-zinc-800' : 'border-slate-200/80'
              }`}
            >
              {scoreMode !== 'full' && (
                <ModuleTabsBar
                  tabs={SECTION_TABS}
                  activeTab={activeScoreSkill}
                  onSelect={setActiveScoreSkill}
                  spreadTabs
                  darkMode={darkMode}
                />
              )}

              {scoreFilteredAttempts.length === 0 ? (
                <ScoreEmptyState darkMode={darkMode} />
              ) : (
                <div className="space-y-3">
                  {scoreFilteredAttempts.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                        darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200/80 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            darkMode ? 'bg-[#202632] text-[#4ea5f5]' : 'bg-[#eef3f8] text-[#0b4a7b]'
                          }`}
                        >
                          <FileText className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 ${
                              darkMode ? 'text-white' : 'text-[#0b4a7b]'
                            }`}
                          >
                            <span>{entry.title}</span>
                            <Monitor className="w-3.5 h-3.5 text-slate-400" />
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>
                              Date Taken: {new Date(entry.completedAt).toLocaleDateString('en-GB')}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 ml-auto">
                        {!entry.isManaged && <Link
                          to={`${dataset.routes.analytics}/${entry.id}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            darkMode
                              ? 'border-zinc-700 text-zinc-200 hover:border-[#4ea5f5]'
                              : 'border-slate-200 text-[#0b4a7b] hover:border-[#0b4a7b]'
                          }`}
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>Analytics</span>
                        </Link>}
                        <Link
                          to={`${dataset.routes.viewScore}/${entry.id}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            darkMode
                              ? 'border-purple-700/60 text-purple-300 hover:bg-purple-950/40'
                              : 'border-purple-200 text-purple-600 hover:bg-purple-50'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>View Score</span>
                        </Link>
                        {entry.isManaged && entry.pending?.length > 0 && (
                          <button type="button" onClick={() => {
                            const item = { id: entry.testId, title: entry.title, mode: entry.mode };
                            setManagedExam({ item, resume: { id: Number(entry.id.slice('managed-'.length)) } });
                          }} className="min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold dark:border-zinc-700">Resume scoring</button>
                        )}
                        {scoreMode === 'full' && !entry.isManaged && (
                          <Link
                            to={`${dataset.routes.aiFeedback}/${entry.id}`}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              darkMode
                                ? 'border-sky-700/60 text-sky-300 hover:bg-sky-950/40'
                                : 'border-sky-200 text-sky-600 hover:bg-sky-50'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>AI Feedback</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setPendingDeleteAttempt(entry)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 hover:bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-500 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <PTEDashboardTealFooter />
      <MockActionToast message={toastMsg} />

      {customModalOpen && (
        <CreateCustomMockModal
          key={`${activeTrack}-${dataset.customDefaultCount}`}
          onClose={() => setCustomModalOpen(false)}
          trackLabel={dataset.trackLabel}
          customBounds={dataset.customBounds}
          defaultCount={dataset.customDefaultCount}
          onCreateTest={handleCreateCustomMock}
        />
      )}

      {pendingNewTestItem && (
        <ConfirmStartNewMockModal
          unfinishedTitle={inProgressSession?.title}
          pendingTitle={pendingNewTestItem.title}
          onConfirmYes={() => launchFreshMockSession(pendingNewTestItem)}
          onCancelNo={() => setPendingNewTestItem(null)}
        />
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDeleteAttempt)}
        title="Delete Mock Test Record?"
        message="Are you sure you want to delete this mock test score record? This action cannot be undone."
        itemLabel={pendingDeleteAttempt?.title || ''}
        darkMode={darkMode}
        busy={deletingAttempt}
        onCancel={() => setPendingDeleteAttempt(null)}
        onConfirm={handleDeleteAttempt}
      />

      {managedExam && <PublishedMockExam key={managedExam.item.id} track={activeTrack}
        item={managedExam.item} resume={managedExam.resume} darkMode={darkMode} viewScoreRoute={dataset.routes.viewScore}
        onReport={handleManagedReport} onClose={() => { setManagedExam(null); refreshCatalog((value) => value + 1); }} />}

      {activeExamSession && (
        <MockTestExamShell
          key={`${activeTrack}-${activeExamSession.testId}-${activeExamSession.startedAt}`}
          initialSession={activeExamSession}
          isCore={isCoreMode}
          trackLabel={dataset.trackLabel}
          viewScoreRoute={dataset.routes.viewScore}
          onPersistSession={handlePersistExamSession}
          onFinishAttempt={handleCompleteAttempt}
          onSaveAndExit={handleSaveAndExitExam}
        />
      )}

      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Scroll to top"
        className="fixed bottom-6 right-6 z-30 w-9 h-9 rounded-full border border-[#3dc8c1] bg-white text-[#1ea7a1] hover:bg-[#e5f8f6] shadow-md flex items-center justify-center transition cursor-pointer"
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </div>
  );
}
