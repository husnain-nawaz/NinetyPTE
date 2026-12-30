import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  BarChart3,
  Bookmark,
  Calendar,
  FileClock,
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
import { getStoredUser } from '../../frontend/src/utils/auth';
import { MOCK_DIFFICULTY_LABELS, MOCK_SKILLS } from '../../backend/shared/mockTestPlans.js';
import { matchesMockCatalogKind, MOCK_CATALOG_KINDS } from '../../backend/shared/mockCatalogKinds.js';
import { isCustomMockId } from '../../backend/shared/customMockId.js';
import { isFullMockQuestionCount } from '../../backend/shared/mockTestTiming.js';
import { ListRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import PublishedMockExam from './exam-runner/PublishedMockExam';
import { mockExamRequest, readManagedResume, readManagedStart, writeManagedResume, writeManagedStart } from './managedMockApi';
import { useMockScores } from './score-history/useMockScores';
import { notifyLearningActivity } from '../shared/analytics/learningActivity';
import { MockActionToast } from './MockReportIssueModal';
import {
  mockCatalogAction, mockCatalogControlTone, mockCatalogInk, mockCatalogPanel,
  MockCatalogAttempts, MockCatalogBuyLink, MockCatalogCard, MockCatalogCreate, MockCatalogHeading, MockCatalogKinds,
  MockCatalogPagination, MockCatalogQuestionCount, MockCatalogSearch, MockCatalogToolbar,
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
  customMockCreatedAt,
  deleteCustomMock,
  getMockTestsDataset,
  getFullMockTiming,
  MOCK_DIFFICULTY_FILTERS,
  MOCK_TEST_MODES,
  readCustomMocks,
  readMockAttempts,
  readMockBookmarks,
  saveMockBookmarks,
  SECTION_TABS,
} from './mockTestsData';

const PAGE_SIZE = 19;
const defaultKinds = { prediction: false, preset: true };
const rowAction = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-[border-color] motion-reduce:transition-none sm:text-sm';
const catalogList = `divide-y divide-theme-primary/20 overflow-hidden rounded-xl border dark:divide-[var(--theme-dark-border,#283354)] ${mockCatalogPanel}`;
const mockDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const badgeColors = {
  Free: 'bg-theme-primary/10 text-theme-secondary dark:text-theme-dark-accent',
  Easy: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  Medium: 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
  Difficult: 'bg-rose-500/10 text-rose-800 dark:text-rose-300',
};

const getAttemptsCount = (item, attemptsCountMap) =>
  (item?.attempts || 0) + (attemptsCountMap[item?.id] || 0);

function MockProgressRing({ percent }) {
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.max(0, Math.min(100, percent)) / 100) * circumference;

  return (
    <div
      className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-theme-primary/10 sm:size-11"
    >
      <svg className="size-full -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          className="stroke-theme-primary/20"
          strokeWidth="3.5"
        />
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          className="stroke-theme-primary"
          strokeWidth="3.5"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </svg>
      <span className={`absolute text-[9px] font-extrabold ${mockCatalogInk}`}>
        {percent}%
      </span>
    </div>
  );
}

function StudentMockCard({
  item, attemptsCount, inProgressPercent, bookmarked, onStart, onToggleBookmark, onDelete, featured, buyHref, discountHref, checkingAccess,
  startPending, startDisabled,
}) {
  const isResumable = inProgressPercent !== null;
  const ButtonIcon = isResumable ? RotateCcw : Play;
  const badge = featured ? 'Free' : item.difficulty;

  return <MockCatalogCard student joined={!featured} kind={featured ? 'free' : undefined} icon={featured ? Gift : undefined}
    title={<>{item.title}{item.createdAt && <time dateTime={item.createdAt} className="ms-2 inline-block text-xs font-normal text-slate-600 dark:text-[var(--theme-dark-muted-text,#94a3b8)]">{mockDateFormat.format(new Date(item.createdAt))}</time>}</>}
    metadata={<>
      <MockCatalogQuestionCount count={item.questions} />
      <MockCatalogAttempts count={attemptsCount} />
      {MOCK_CATALOG_KINDS[item.catalogKind]}
      {item.mode !== 'sectional' && item.durationMinutes > 0 && <span>{item.durationMinutes} min</span>}
    </>}
    actions={<>
      {discountHref && <span className={`text-xs sm:text-sm ${mockCatalogInk}`}>
        <span className="hidden xl:inline">Have a discount code? </span>
        <Link to={discountHref} aria-label={`Enter discount code for ${item.title}`} className="inline-flex min-h-11 items-center rounded-md px-1 font-semibold underline decoration-theme-primary underline-offset-3 focus-visible:outline-2 focus-visible:outline-theme-primary dark:text-theme-dark-accent">
          <span className="xl:hidden">Enter discount code</span><span className="hidden xl:inline">Enter code</span>
        </Link>
      </span>}
      {badgeColors[badge] && <span className={`rounded-full px-3 py-1 text-xs font-bold ${badgeColors[badge]}`}>{badge}</span>}
      {onStart && isResumable && <MockProgressRing percent={inProgressPercent} />}
      {onDelete && <button type="button" onClick={() => onDelete(item)} aria-label={`Delete ${item.title}`}
        className={`${rowAction} border-rose-500/30 bg-rose-500/5 text-rose-800 hover:bg-rose-500/10 focus-visible:outline-2 focus-visible:outline-rose-500 dark:text-rose-300`}>
        <Trash2 aria-hidden="true" className="size-3.5" />Delete
      </button>}
      {checkingAccess ? <span aria-hidden="true" className="loading-shimmer loading-shimmer--block h-11 w-24 rounded-lg" /> :
      buyHref ? <MockCatalogBuyLink to={buyHref} title={item.title} /> : onStart &&
      <button type="button" onClick={() => onStart(item)} disabled={startDisabled} aria-busy={startPending || undefined}
        className={`${rowAction} ${mockCatalogControlTone} sm:min-w-24 disabled:cursor-default disabled:opacity-55`}>
        <ButtonIcon className="size-3" aria-hidden="true" />
        <span>{startPending ? 'Opening…' : isResumable ? 'Resume' : attemptsCount > 0 ? 'Retake' : 'Start'}</span>
      </button>}
      <button type="button" onClick={() => onToggleBookmark(item.id)}
        aria-label={bookmarked ? `Remove bookmark for ${item.title}` : `Bookmark ${item.title}`}
        aria-pressed={bookmarked}
        className={`grid size-11 cursor-pointer place-items-center rounded-md focus-visible:outline-2 focus-visible:outline-theme-primary ${bookmarked ? 'text-theme-secondary dark:text-theme-dark-accent' : 'text-slate-500 hover:text-theme-secondary dark:text-[var(--theme-dark-muted-text,#94a3b8)] dark:hover:text-theme-dark-accent'}`}>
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

  const [kinds, setKinds] = useState(defaultKinds);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterValue, setFilterValue] = useState('All');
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
  const [pendingDeleteMock, setPendingDeleteMock] = useState(null);
  const [pendingDeleteAttempt, setPendingDeleteAttempt] = useState(null);
  const [deletingAttempt, setDeletingAttempt] = useState(false);
  const [managedCatalog, setManagedCatalog] = useState({});
  const [catalogError, setCatalogError] = useState('');
  const [catalogRevision, refreshCatalog] = useState(0);
  const [access, setAccess] = useState(null);
  const [accessError, setAccessError] = useState(false);
  const [managedExam, setManagedExam] = useState(null);
  const [startingMockId, setStartingMockId] = useState(null);
  const mockStartRequest = useRef(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);
  const buyPath = isCoreMode ? '/v1/core/buy-subscription' : '/v1/buy-subscription';
  const checkingAccess = !access && !accessError;
  const hasUnlimitedMockAccess = Boolean(access?.staffAccess || access?.subscription);
  const hasUnlockedMock = (id) => hasUnlimitedMockAccess || Boolean(access?.unlockedCodes?.includes(id));
  function canOpenMock(item) {
    return (item?.isManaged || isCustomMockId(item?.id, activeTrack)) && (hasUnlockedMock(item.id) || access?.credits > 0);
  }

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

  useEffect(() => () => mockStartRequest.current?.abort(), [activeTrack, mode, topTab]);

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
    const request = new AbortController();
    setAccessError(false);
    mockExamRequest('/access', { signal: request.signal }).then((current) => {
      if (!request.signal.aborted) setAccess(current);
    }, () => {
      if (!request.signal.aborted) { setAccess(null); setAccessError(true); }
    });
    return () => request.abort();
  }, [catalogRevision]);

  const scoreHistory = useMockScores(activeTrack);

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
    () => [...(scoreHistory.data ?? []), ...(attemptsStore[activeTrack] ?? [])],
    [attemptsStore, activeTrack, scoreHistory.data]
  );
  const customMocks = useMemo(
    () => (customMocksStore[activeTrack] || []).map((mock) => {
      const questions = isFullMockQuestionCount(mock.questions) ? mock.questions : dataset.customDefaultCount;
      const created = customMockCreatedAt(mock);
      const createdAt = Number.isFinite(created) ? new Date(created).toISOString() : undefined;
      return { ...mock, createdAt, questions, durationMinutes: getFullMockTiming(activeTrack, questions).durationMinutes };
    }),
    [customMocksStore, activeTrack, dataset.customDefaultCount]
  );

  const attemptsCountMap = useMemo(() => {
    const counts = {};
    attemptsByTrack.forEach((entry) => {
      counts[entry.testId] = (counts[entry.testId] || 0) + 1;
    });
    return counts;
  }, [attemptsByTrack]);

  const managedResume = readManagedResume(activeTrack);
  const publishedRows = useMemo(() => (
    (managedCatalog[activeTrack] ?? []).filter((row) =>
      (row.mode === 'timed_sectional' ? 'timed' : row.mode) === mode &&
      (mode === 'full' || MOCK_SKILLS[row.skillSection] === activeSkill))
      .map((row) => ({
        ...row, id: row.blueprintCode, mode, questions: row.questionCount,
        skill: MOCK_SKILLS[row.skillSection], trackLabel: dataset.trackLabel,
        difficulty: MOCK_DIFFICULTY_LABELS[row.difficulty], isManaged: true, catalogKind: row.catalogKind ?? 'preset',
      }))
  ), [mode, activeSkill, dataset.trackLabel, activeTrack, managedCatalog]);

  const { filteredPublished, filteredCustom } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesFilters = (item) => {
      if (q && !item.title.toLowerCase().includes(q)) return false;
      if (filterValue === 'Bookmark') return bookmarkedIds.includes(item.id);
      return filterValue === 'All' || item.difficulty === filterValue;
    };
    return {
      filteredPublished: publishedRows.filter((item) => matchesMockCatalogKind(item.catalogKind, kinds) && matchesFilters(item)),
      filteredCustom: mode === 'full' ? customMocks.filter(matchesFilters) : [],
    };
  }, [publishedRows, customMocks, mode, kinds, searchQuery, filterValue, bookmarkedIds]);

  const totalPages = Math.max(1, Math.ceil(filteredPublished.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const visibleRows = filteredPublished.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const scoreFilteredAttempts = useMemo(
    () =>
      (scoreHistory.data ?? []).filter((item) => {
        if (item.mode !== scoreMode) return false;
        if (scoreMode !== 'full') return item.skill === activeScoreSkill;
        return true;
      }),
    [scoreHistory.data, scoreMode, activeScoreSkill]
  );

  const handleSelectTopTab = (nextTopTab) => {
    navigate(nextTopTab === 'scores' ? dataset.routes.scores : dataset.routes[mode]);
  };

  const handleSelectMode = (nextMode) => {
    navigate(dataset.routes[nextMode]);
  };

  const handleResetFilters = () => {
    setKinds(defaultKinds);
    setSearchQuery('');
    setFilterValue('All');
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
    if (!isFullMockQuestionCount(payload.questions)) return 'Choose a question count within the allowed range.';
    const created = {
      id: `${activeTrack}-custom-${globalThis.crypto.randomUUID()}`,
      mode: 'full',
      title: payload.title,
      createdAt: new Date().toISOString(),
      questions: payload.questions,
      attempts: 0,
      trackLabel: dataset.trackLabel,
      difficulty: payload.difficulty,
      durationMinutes: getFullMockTiming(activeTrack, payload.questions).durationMinutes,
    };
    try {
      const next = appendCustomMock(activeTrack, created);
      setCustomMocksStore((prev) => ({ ...prev, [activeTrack]: next }));
      setSearchQuery('');
      setFilterValue('All');
      setCurrentPage(1);
    } catch {
      return 'Your browser could not save this mock test.';
    }
  };

  const handleDeleteCustomMock = () => {
    const { item, track } = pendingDeleteMock;
    try {
      const next = deleteCustomMock(track, item.id);
      setCustomMocksStore((prev) => ({ ...prev, [track]: next }));
      if (readInProgressMock(track)?.testId === item.id) clearInProgressMock(track);
      setInProgressStore((prev) => prev[track]?.testId === item.id ? { ...prev, [track]: null } : prev);
      setBookmarkedIds((prev) => {
        const bookmarks = prev.filter((id) => id !== item.id);
        if (bookmarks.length !== prev.length) saveMockBookmarks(bookmarks);
        return bookmarks;
      });
      setPendingDeleteMock(null);
      triggerToast('Custom mock deleted.');
    } catch {
      setPendingDeleteMock({ item, track, error: 'Your browser could not delete this mock test.' });
    }
  };

  const handleCompleteAttempt = (attempt) => {
    clearInProgressMock(activeTrack);
    setInProgressStore((prev) => ({ ...prev, [activeTrack]: null }));
    const next = appendMockAttempt(activeTrack, attempt);
    setAttemptsStore((prev) => ({ ...prev, [activeTrack]: next }));
  };

  async function openMock(testItem) {
    if (mockStartRequest.current || !canOpenMock(testItem)) return;
    const saved = testItem.isManaged ? readManagedResume(activeTrack) : null;
    if (saved?.id && saved.item?.id === testItem.id && hasUnlockedMock(testItem.id)) {
      setManagedExam({ item: testItem, resume: saved });
      return;
    }

    const request = new AbortController();
    const userId = getStoredUser()?.id;
    const isCurrent = () => !request.signal.aborted && getStoredUser()?.id === userId;
    let key;
    mockStartRequest.current = request;
    setStartingMockId(testItem.id);
    try {
      if (testItem.isManaged) {
        const pending = readManagedStart(activeTrack) ?? (saved?.id ? null : saved);
        const pendingKey = pending?.item?.id === testItem.id && pending.item.version === testItem.version ? pending.key : null;
        key = pendingKey ?? crypto.randomUUID();
        writeManagedStart(activeTrack, { item: testItem, key });
        const run = await mockExamRequest('/runs', {
          method: 'POST', body: { code: testItem.id, version: testItem.version, key }, signal: request.signal,
        });
        if (!isCurrent()) return;
        writeManagedResume(activeTrack, { item: testItem, key, id: run.id });
        if (readManagedStart(activeTrack)?.key === key) writeManagedStart(activeTrack, null);
        setManagedExam({ item: testItem, initialRun: run });
      } else {
        const session = inProgressSession?.testId === testItem.id ? inProgressSession : createMockSession(testItem, isCoreMode);
        const updatedAccess = await mockExamRequest('/custom/unlock', {
          method: 'POST', body: { id: testItem.id, track: activeTrack }, signal: request.signal,
        });
        if (!isCurrent()) return;
        setAccess(updatedAccess);
        saveInProgressMock(activeTrack, session);
        setInProgressStore((prev) => ({ ...prev, [activeTrack]: session }));
        setActiveExamSession(session);
      }
    } catch (error) {
      if (!isCurrent()) return;
      if (key && [400, 403, 404, 409].includes(error.status) && readManagedStart(activeTrack)?.key === key) {
        writeManagedStart(activeTrack, null);
      }
      if ([403, 404, 409].includes(error.status)) refreshCatalog((value) => value + 1);
      notify.error(error.message);
    } finally {
      if (mockStartRequest.current === request) {
        mockStartRequest.current = null;
        setStartingMockId(null);
      }
    }
  }

  const handleRequestStartTest = (testItem) => {
    if (mockStartRequest.current || !canOpenMock(testItem)) return;
    if (!testItem.isManaged && inProgressSession && inProgressSession.testId !== testItem.id) {
      setPendingNewTestItem(testItem);
      return;
    }
    openMock(testItem);
  };

  const handleManagedReport = useCallback(() => notifyLearningActivity(), []);

  async function handleDeleteAttempt() {
    if (!pendingDeleteAttempt) return;
    setDeletingAttempt(true);
    try {
      await mockExamRequest(`/attempts/${pendingDeleteAttempt.id.replace(/^(managed|saved)-/, '')}`, { method: 'DELETE' });
      notifyLearningActivity();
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

  function renderMockCard(item) {
    const canStart = canOpenMock(item);
    const needsPurchase = access && !canStart;
    const purchaseHref = `${buyPath}?tab=mock-tests`;
    const discountHref = `${purchaseHref}&discount=1`;
    const managedRunSaved = managedResume?.item?.id === item.id && managedResume.id && hasUnlockedMock(item.id);
    const inProgressPercent = managedRunSaved ? 0 : inProgressSession?.testId === item.id ? getSessionProgressPercent(inProgressSession) : null;
    return <StudentMockCard key={item.id} item={item} attemptsCount={getAttemptsCount(item, attemptsCountMap)}
      featured={item.isFree} inProgressPercent={inProgressPercent} bookmarked={bookmarkedIds.includes(item.id)}
      onStart={canStart ? handleRequestStartTest : undefined} onToggleBookmark={handleToggleBookmark}
      startPending={startingMockId === item.id} startDisabled={startingMockId !== null}
      onDelete={!item.isFree && !item.isManaged ? (mock) => setPendingDeleteMock({ item: mock, track: activeTrack }) : undefined}
      checkingAccess={!item.isFree && checkingAccess} buyHref={needsPurchase ? purchaseHref : undefined}
      discountHref={needsPurchase ? discountHref : undefined} />;
  }

  return (
    <div
      className="min-h-screen flex flex-col bg-[var(--theme-light-bg,#f6f7fb)] font-sans text-slate-800 dark:bg-[var(--theme-dark-canvas,#080b14)] dark:text-[var(--theme-dark-text,#f8fafc)]"
    >
      <PTEDashboardHeader />

      <main className="mx-auto w-full max-w-[112rem] flex-1 space-y-5 px-4 py-6 sm:px-6 lg:space-y-6 lg:px-8 lg:py-8 2xl:px-10">
        <MockCatalogHeading student />

        {/* Top Segmented Tabs + Score History Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Mock test views"
            className={`grid w-full grid-cols-2 gap-1 rounded-2xl border p-1 sm:max-w-[32rem] ${mockCatalogPanel}`}
          >
            <button
              type="button"
              onClick={() => handleSelectTopTab('mock-test')}
              aria-pressed={topTab === 'mock-test'}
              className={`min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                topTab === 'mock-test'
                  ? 'bg-theme-primary text-theme-on-primary focus-visible:outline-theme-on-primary'
                  : `${mockCatalogInk} hover:bg-theme-primary/10 focus-visible:outline-theme-primary`
              }`}
            >
              Mock Test
            </button>
            <button
              type="button"
              onClick={() => handleSelectTopTab('scores')}
              aria-pressed={topTab === 'scores'}
              className={`min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                topTab === 'scores'
                  ? 'bg-theme-primary text-theme-on-primary focus-visible:outline-theme-on-primary'
                  : `${mockCatalogInk} hover:bg-theme-primary/10 focus-visible:outline-theme-primary`
              }`}
            >
              Scores
            </button>
          </nav>

          <Link
            to={dataset.routes.history}
            className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-theme-secondary px-5 text-sm font-bold text-theme-on-secondary shadow-2xs hover:bg-theme-secondary-hover hover:text-theme-on-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary"
          >
            <FileClock aria-hidden="true" className="size-4" />
            <span>Score History</span>
          </Link>
        </div>

        {topTab === 'mock-test' ? (
          <section className={`space-y-4 rounded-3xl border p-3 shadow-sm sm:p-5 ${mockCatalogPanel}`}>
            <MockCatalogToolbar mode={mode} onSelectMode={handleSelectMode} segmented>
              <div className="flex w-full flex-wrap items-center gap-2.5 text-xs lg:w-auto lg:flex-1 xl:justify-end">
                <MockCatalogKinds filters={kinds} onChange={(kind, value) => {
                  setKinds((current) => ({ ...current, [kind]: value }));
                  setCurrentPage(1);
                }} />
                <MockCatalogSearch stretch value={searchQuery} onChange={(value) => {
                  setSearchQuery(value);
                  setCurrentPage(1);
                }} />
                <select aria-label="Filter mock tests" value={filterValue}
                  className={`${mockCatalogAction} min-h-11 sm:text-sm`}
                  onChange={(event) => { setFilterValue(event.target.value); setCurrentPage(1); }}>
                  {MOCK_DIFFICULTY_FILTERS.map((option) => <option key={option} value={option}>{option === 'All' ? 'All difficulties' : option}</option>)}
                </select>
                <button type="button" onClick={handleResetFilters}
                  className={`${mockCatalogAction} min-h-11 sm:text-sm`}>
                  Reset
                </button>
              </div>
            </MockCatalogToolbar>

            {mode === 'full' ? (
              <div className="space-y-3">
                <MockCatalogCreate student detail="Choose the length and difficulty of a full mock."
                  range={dataset.customRangeLabel} onCreate={() => setCustomModalOpen(true)} />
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

            {managedResume?.id && managedResume.item && hasUnlockedMock(managedResume.item.id) && !visibleRows.some(({ id }) => id === managedResume.item.id) &&
              <button type="button" disabled={startingMockId !== null} onClick={() => setManagedExam({ item: managedResume.item, resume: managedResume })}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-theme-primary/35 bg-theme-primary/10 px-4 text-sm font-semibold disabled:opacity-55 ${mockCatalogInk}`}>
              <RotateCcw aria-hidden="true" className="size-4" /> Open saved mock · {managedResume.item.title}
            </button>}
            {catalogError && <p role="status" className="text-xs text-rose-700 dark:text-rose-300">
              {catalogError} <button type="button" className="underline" onClick={() => refreshCatalog((value) => value + 1)}>Retry</button>
            </p>}
            {accessError && <p role="status" className="text-xs text-rose-700 dark:text-rose-300">
              Could not check mock access. <button type="button" className="underline" onClick={() => refreshCatalog((value) => value + 1)}>Retry</button>
            </p>}
            {access && !hasUnlimitedMockAccess && <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-sm ${mockCatalogInk}`}>
              <span>{access.credits} available mock {access.credits === 1 ? 'voucher' : 'vouchers'}</span>
              <Link className="inline-flex min-h-11 items-center font-bold underline underline-offset-2" to="/v1/profile/vouchers?type=mock">My Vouchers</Link>
            </div>}
            {filteredCustom.length > 0 && <section aria-labelledby="custom-mock-heading" className="space-y-2.5">
              <h2 id="custom-mock-heading" className={`text-base font-extrabold sm:text-lg ${mockCatalogInk}`}>CYO Mock Tests</h2>
              <div className={`${catalogList} border-s-[3px] border-s-theme-primary`}>{filteredCustom.map(renderMockCard)}</div>
            </section>}

            <section aria-labelledby="published-mock-heading" className="space-y-2.5">
              <h2 id="published-mock-heading" className={`text-base font-extrabold sm:text-lg ${mockCatalogInk}`}>Mock Tests</h2>
              {visibleRows.length > 0 ? <div className={catalogList}>{visibleRows.map(renderMockCard)}</div> :
                !Object.hasOwn(managedCatalog, activeTrack) && !catalogError ? <ListRowsSkeleton label="Loading mock tests" /> : !catalogError && (
                  <ScoreEmptyState message="No published mocks match your filters." darkMode={darkMode} />
                )}
              <MockCatalogPagination compact page={safePage} totalPages={totalPages} onChange={setCurrentPage} />
            </section>
          </section>
        ) : (
          /* Mock Test -> Scores View (/mock-test-result-list) */
          <section
            className={`rounded-2xl border p-4 sm:p-6 shadow-2xs space-y-5 ${mockCatalogPanel}`}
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
                      className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary ${
                        isActive
                          ? 'bg-theme-primary text-theme-on-primary shadow-2xs'
                          : `${mockCatalogInk} hover:bg-theme-primary/10`
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

            </div>

            <div className={`rounded-xl border min-h-[340px] p-4 space-y-4 ${mockCatalogPanel}`}>
              {scoreMode !== 'full' && (
                <ModuleTabsBar
                  tabs={SECTION_TABS}
                  activeTab={activeScoreSkill}
                  onSelect={setActiveScoreSkill}
                  spreadTabs
                  darkMode={darkMode}
                />
              )}

              {scoreHistory.pending && <p role="status" className="py-12 text-center text-sm">Loading saved scores…</p>}
              {scoreHistory.error && <p role="alert" className="text-sm">Could not refresh scores. <button type="button" className="font-semibold underline" onClick={scoreHistory.refresh}>Retry</button></p>}
              {scoreHistory.data && (scoreFilteredAttempts.length === 0 ? (
                <ScoreEmptyState darkMode={darkMode} />
              ) : (
                <div className="space-y-3">
                  {scoreFilteredAttempts.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${mockCatalogPanel}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-theme-primary/10 text-theme-secondary dark:text-theme-dark-accent"
                        >
                          <FileText className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 ${mockCatalogInk}`}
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
                        {!entry.gradingPending && <Link
                          to={`${dataset.routes.analytics}/${entry.id}`}
                          className={rowAction}
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>Analytics</span>
                        </Link>}
                        <Link
                          to={`${dataset.routes.viewScore}/${entry.id}`}
                          className={rowAction}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>View Score</span>
                        </Link>
                        {entry.gradingPending && (
                          <button type="button" onClick={() => {
                            const item = { id: entry.testId, title: entry.title, mode: entry.mode };
                            setManagedExam({ item, resume: { id: Number(entry.id.slice('managed-'.length)) } });
                          }} className={`min-h-9 ${rowAction}`}>Resume scoring</button>
                        )}
                        {scoreMode === 'full' && !entry.gradingPending && (
                          <Link
                            to={`${dataset.routes.aiFeedback}/${entry.id}`}
                            className={rowAction}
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
              ))}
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
          track={activeTrack}
          customBounds={dataset.customBounds}
          defaultCount={dataset.customDefaultCount}
          onCreateTest={handleCreateCustomMock}
        />
      )}

      <ConfirmDeleteModal native open={Boolean(pendingDeleteMock)}
        title="Delete custom mock test?"
        message="This removes the custom mock and any unfinished attempt from this browser. Completed scores stay in your history."
        itemLabel={pendingDeleteMock?.item.title || ''} error={pendingDeleteMock?.error} darkMode={darkMode}
        onConfirm={handleDeleteCustomMock} onCancel={() => setPendingDeleteMock(null)} />

      {pendingNewTestItem && (
        <ConfirmStartNewMockModal
          unfinishedTitle={inProgressSession?.title}
          pendingTitle={pendingNewTestItem.title}
          onConfirmYes={() => {
            setPendingNewTestItem(null);
            openMock(pendingNewTestItem);
          }}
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
        item={managedExam.item} resume={managedExam.resume} initialRun={managedExam.initialRun} darkMode={darkMode} viewScoreRoute={dataset.routes.viewScore}
        onReport={handleManagedReport} onClose={() => { setManagedExam(null); refreshCatalog((value) => value + 1); }} />}

      {activeExamSession && isCustomMockId(activeExamSession.testId, activeTrack) && hasUnlockedMock(activeExamSession.testId) && (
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
        className={`fixed bottom-6 right-6 z-30 w-9 h-9 rounded-full border shadow-md flex items-center justify-center cursor-pointer ${mockCatalogControlTone}`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </div>
  );
}
