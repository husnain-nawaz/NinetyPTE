import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart2,
  BookOpen,
  CheckCircle2,
  Clock,
  Headphones,
  Mic,
  PenLine,
} from 'lucide-react';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import { usePortal } from '../portalContext';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { getLearningHistoryViewKey } from '../../../frontend/src/utils/auth';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { formatCalendarDate, parseCalendarDay } from '../../../ApexPanel/components/adminCalendarDates';
import ScoreAnalysisModal from './ScoreAnalysisModal';
import { buildModalPayload } from '../../practice-arena/BottomCommunityTabs';
import { fetchTaskEvaluationsGrouped, mapStoredEvaluations } from '../../practice-arena/services/aiScoringApi';
import { fetchPracticeQuestion, fetchPracticeReferences } from '../../practice-arena/services/practiceApi';
import { resolvePracticeTask } from '../../practice-arena/practiceTaskCatalog';
import {
  getPracticeHistoryOverview,
  getPracticeHistoryTask,
  TASK_BADGE_THEMES,
} from './practiceHistoryData';
import { practiceHistoryBounds } from './practiceHistoryDates';
import { PracticeDetailRow, PracticeDetailsPagination } from './SectionPracticeHistoryDetails';

const ROWS_PER_PAGE = 10;
const DEFAULT_PLACEHOLDER_ROWS = 4;

const TASK_HEADER_ICONS = {
  speaking: Mic,
  writing: PenLine,
  reading: BookOpen,
  listening: Headphones,
};

function PracticeCount({ icon: Icon, color, label, value, pending }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2.5 sm:px-4">
      <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${color} text-white`}>
        <Icon className="w-3.5 h-3.5" />
      </span>
      <div>
        <p className="text-xs font-medium leading-4 text-slate-500">{label}</p>
        <p className="flex h-5 items-center text-sm font-extrabold text-slate-900 tabular-nums">
          {pending ? <Shimmer className="h-3 w-4" /> : value}
        </p>
      </div>
    </div>
  );
}

/**
 * In-portal Section Practice History page (/v1/section-practice-history &
 * /v1/core/section-practice-history), listing individual question attempts
 * and opening the detailed AI Score / Score Analysis modal.
 */
export default function SectionPracticeHistoryPage({ syncCoreMode = false }) {
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const { portalMode, setPortalMode } = usePortal();
  const isCoreMode = portalMode === 'core' || syncCoreMode;
  const activeTrack = isCoreMode ? 'core' : 'academic';

  useEffect(() => {
    if (syncCoreMode) {
      setPortalMode('core');
    }
  }, [syncCoreMode, setPortalMode]);

  const rawCode = (searchParams.get('task') || 'RS').toUpperCase();
  const skill = searchParams.get('skill');
  const day = searchParams.get('date');
  const selectedDay = parseCalendarDay(day) ? day : '';
  const catalogTask = getPracticeHistoryTask(rawCode, skill);
  const user = useStoredAuthUser();
  const scope = `${activeTrack}:${catalogTask.skill}:${catalogTask.slug}:${selectedDay}:${getLearningHistoryViewKey(user)}`;
  const [savedSection, setSavedSection] = useState(null);
  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    const { skill: taskSkill, slug: taskSlug } = catalogTask;
    const options = { track: activeTrack, skill: taskSkill, taskSlug };
    const meta = resolvePracticeTask(taskSkill, taskSlug, isCoreMode);
    const bounds = selectedDay ? practiceHistoryBounds(selectedDay, selectedDay) : undefined;
    fetchTaskEvaluationsGrouped({ ...options, bounds, signal: controller.signal })
      .then((grouped) => {
        if (controller.signal.aborted) return;
        const rows = Object.entries(grouped).flatMap(([qid, entries]) => {
          const attempts = mapStoredEvaluations(entries.filter(e => !e.sourceType || e.sourceType === 'practice'));
          return attempts.map(attempt => {
            const { row, meta: scoreMeta } = buildModalPayload(meta, { id: qid, title: catalogTask.title }, attempt);
            return { ...row, sortTime: attempt.sortTime, detectedTranscript: attempt.detectedTranscript, lookup: qid, attempt, options, meta, scoreMeta,
              badges: [{ skill: taskSkill[0].toUpperCase(), value: `${attempt.score}/90` }], practicedCount: attempts.length };
          });
        }).sort((a, b) => b.sortTime - a.sortTime);
        setSavedSection({ scope, rows });
      }).catch(error => {
        if (!controller.signal.aborted) setSavedSection({ scope, rows: [], error: error.message });
      });
    return () => controller.abort();
  }, [catalogTask, activeTrack, isCoreMode, scope, selectedDay, user?.id]);
  const currentSection = savedSection?.scope === scope ? savedSection : null;
  const loadingSection = !currentSection;
  const savedRows = currentSection?.rows ?? [];
  const taskMeta = { ...catalogTask, rows: savedRows, ansCount: savedRows.length,
    pracQs: new Set(savedRows.map(row => row.questionId)).size,
    dateLabel: selectedDay ? formatCalendarDate(selectedDay) : savedRows.length ? new Date(savedRows[0].sortTime).toLocaleDateString() : '' };
  const overview = useMemo(() => getPracticeHistoryOverview(activeTrack), [activeTrack]);

  const [pageByTask, setPageByTask] = useState({});
  const [selection, setSelectedAttempt] = useState(null);
  const selectedAttempt = selection?.scope === scope ? selection.row : null;
  const [detailedAttempt, setDetailedAttempt] = useState(null);
  useEffect(() => {
    if (!selectedAttempt?.lookup) return;
    const controller = new AbortController();
    fetchPracticeQuestion({ ...selectedAttempt.options, signal: controller.signal }, selectedAttempt.lookup)
      .then(({ question }) => {
        if (controller.signal.aborted || !question) return;
        const { row } = buildModalPayload(selectedAttempt.meta, question, selectedAttempt.attempt);
        setDetailedAttempt({ source: selectedAttempt, row: { ...selectedAttempt, ...row } });
      }).catch(() => {});
    return () => controller.abort();
  }, [selectedAttempt]);

  const scopeKey = `${activeTrack}:${taskMeta.skill}:${taskMeta.code}:${selectedDay}`;
  const currentPage = pageByTask[scopeKey] || 1;
  const setCurrentPage = (page) => setPageByTask((prev) => ({ ...prev, [scopeKey]: page }));

  const totalRows = taskMeta.rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / ROWS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * ROWS_PER_PAGE;
  const visibleRows = taskMeta.rows.slice(startIdx, startIdx + ROWS_PER_PAGE);
  const attemptCountHint = state?.practiceHistoryAttemptCount;
  const expectedRows = Number.isSafeInteger(attemptCountHint) && attemptCountHint > 0
    ? Math.min(attemptCountHint, 100) : DEFAULT_PLACEHOLDER_ROWS;
  const placeholderPages = Math.ceil(expectedRows / ROWS_PER_PAGE);
  const [questionReferences, setQuestionReferences] = useState(null);
  const visibleScope = visibleRows[0]?.options;
  const referencesKey = visibleScope ? JSON.stringify([...new Set(visibleRows.map(({ lookup }) => lookup))]) : '';
  useEffect(() => {
    if (!referencesKey) return;
    const controller = new AbortController();
    fetchPracticeReferences({ ...visibleScope, signal: controller.signal }, JSON.parse(referencesKey)).then(({ rows: questions }) => {
      if (controller.signal.aborted) return;
      const byId = new Map(questions.flatMap((question) => [[String(question.dbId), question], [question.id, question]]));
      setQuestionReferences({ scope: visibleScope, key: referencesKey, byId });
    }).catch(() => {
      if (!controller.signal.aborted) setQuestionReferences({ scope: visibleScope, key: referencesKey, byId: null });
    });
    return () => controller.abort();
  }, [visibleScope, referencesKey]);
  const currentReferences = questionReferences?.scope === visibleScope && questionReferences?.key === referencesKey
    ? questionReferences : null;
  const loadingQuestions = Boolean(referencesKey && !currentReferences);
  const visibleQuestions = currentReferences?.byId;
  const rowsWithQuestions = visibleRows.map((entry) => {
    const question = visibleQuestions?.get(entry.lookup);
    return question ? { ...entry, ...buildModalPayload(entry.meta, question, entry.attempt).row } : entry;
  });

  const theme = TASK_BADGE_THEMES[taskMeta.skill] || TASK_BADGE_THEMES.speaking;
  const HeaderIcon = TASK_HEADER_ICONS[taskMeta.skill] || Mic;

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 flex flex-col font-sans">
      <PTEDashboardHeader />

      {(loadingSection || loadingQuestions) && <p role="status" className="sr-only">Loading practice details</p>}

      <main className="flex-1 w-full max-w-[1140px] mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-6">
        <Link
          to={{ pathname: overview.historyBasePath, search: state?.practiceHistorySearch ? `?${state.practiceHistorySearch}` : '' }}
          className="flex w-fit items-center gap-3 text-sm font-semibold text-theme-secondary transition-colors hover:text-theme-secondary-hover sm:text-base"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-theme-accent-soft">
            <ArrowLeft className="size-4" aria-hidden="true" />
          </span>
          Back to Practice History
        </Link>

        {/* Top Task Header Card */}
        <section className="rounded-2xl bg-white border border-slate-200/80 border-t-[3px] border-t-[#2cc9ba] px-5 py-4 sm:px-6 sm:py-5 shadow-md">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div
                className={`relative w-12 h-12 rounded-xl ${theme.codeBg} text-white flex items-center justify-center shrink-0 shadow-2xs`}
              >
                <HeaderIcon className="w-5 h-5" />
                <span className="absolute -bottom-1 -right-1 rounded bg-white px-1 py-0.2 text-[9px] font-extrabold text-slate-800 shadow-xs">
                  {taskMeta.code}
                </span>
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  {taskMeta.title}
                </h1>
                {(taskMeta.dateLabel || loadingSection) && <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <Clock className="w-3.5 h-3.5" />
                  {taskMeta.dateLabel ? <span>{taskMeta.dateLabel}</span> : <Shimmer className="h-3 w-20" />}
                </p>}
              </div>
            </div>

            <div aria-busy={loadingSection} className="grid grid-cols-2 gap-2.5 sm:flex sm:items-stretch">
              <PracticeCount icon={CheckCircle2} color="bg-[#38c6bd]" label="Questions practiced" value={currentSection?.error ? '—' : taskMeta.pracQs} pending={loadingSection} />
              <PracticeCount icon={BarChart2} color="bg-[#3b82f6]" label="Answers submitted" value={currentSection?.error ? '—' : taskMeta.ansCount} pending={loadingSection} />
            </div>
          </div>
        </section>

        {/* Practice Details Table Card */}
        <section aria-busy={loadingSection || loadingQuestions} className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-md space-y-4">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">Practice Details</h2>

          {loadingSection || totalRows > 0 ? (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80">
              {loadingSection ? Array.from({ length: Math.min(expectedRows, ROWS_PER_PAGE) }, (_, index) => (
                <PracticeDetailRow key={index} />
              )) : rowsWithQuestions.map((row) => (
                <PracticeDetailRow
                  key={row.id}
                  row={row}
                  code={taskMeta.code}
                  theme={theme}
                  questionPending={loadingQuestions}
                  onSelect={(attempt) => setSelectedAttempt({ scope, row: attempt })}
                />
              ))}
            </div>
          ) : (
            <p role={currentSection.error ? 'alert' : 'status'} className="text-sm text-slate-600">
              {currentSection.error || 'No saved attempts for this task.'}
            </p>
          )}

          {(loadingSection || totalRows > 0) && (
            <PracticeDetailsPagination
              page={safePage}
              totalPages={loadingSection ? placeholderPages : totalPages}
              first={startIdx + 1}
              last={Math.min(startIdx + visibleRows.length, totalRows)}
              total={totalRows}
              pending={loadingSection}
              onPageChange={setCurrentPage}
            />
          )}
        </section>
      </main>

      <PTEDashboardTealFooter />

      {selectedAttempt && (
        <ScoreAnalysisModal
          key={selectedAttempt.id}
          taskMeta={selectedAttempt.scoreMeta}
          row={detailedAttempt?.source === selectedAttempt ? detailedAttempt.row : selectedAttempt}
          onClose={() => setSelectedAttempt(null)}
        />
      )}
    </div>
  );
}
