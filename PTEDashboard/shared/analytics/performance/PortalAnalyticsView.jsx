import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart2,
  BookOpen,
  ChevronDown,
  FileCheck2,
  Headphones,
  HelpCircle,
  Mic,
  PenLine,
  Sparkles,
} from 'lucide-react';
import PTEDashboardHeader from '../../PTEDashboardHeader';
import PTEDashboardTealFooter from '../../PTEDashboardTealFooter';
import { ANALYTICS_SKILL_COLORS } from '../analyticsConstants';
import { fetchRealtimeAnalytics, fetchSitePracticeActivity } from '../realtimeAnalyticsApi';
import useStudentLiveData from '../useStudentLiveData';
import { getMockTestsDataset } from '../../../mock-tests/mockTestsData';
import { performanceChartTasks } from '../../../../backend/shared/performanceTasks.js';
import { Shimmer } from '../../../../frontend/src/components/common/LoadingSkeleton';
import {
  AnalyticsBarChartSkeleton,
  AnalyticsChartPlaceholder,
  HalfCircleGauge,
  Last24HoursCommunityChart,
  ProgressAreaChart,
  SkillLegend,
  TaskVerticalBarChart,
} from './AnalyticsCharts';

const GRAPH_TABS = [
  { id: 'progress', label: 'Progress Graph' },
  { id: 'score', label: 'Score Graph' },
  { id: 'time', label: 'Time Graph' },
];

const QUESTION_FILTER_OPTIONS = ['All Questions', 'Prediction', 'New'];

const TIMEFRAME_OPTIONS = ['Last 1 day', 'Last 7 days', 'Last 15 days', 'Last 30 days', 'Last 60 days'];

const SKILL_PILL_LIST = ['Speaking', 'Writing', 'Reading', 'Listening'];

const TIME_SKILL_META = [
  { key: 'Speaking', icon: Mic, iconBg: 'bg-[#fdf1e8]', iconColor: 'text-[#d97736]' },
  { key: 'Writing', icon: PenLine, iconBg: 'bg-[#eef6fc]', iconColor: 'text-[#4f8df9]' },
  { key: 'Reading', icon: BookOpen, iconBg: 'bg-[#eef8f1]', iconColor: 'text-[#3da854]' },
  { key: 'Listening', icon: Headphones, iconBg: 'bg-[#eff4fb]', iconColor: 'text-[#395591]' },
];

function DropdownPill({ options, value, onChange, ariaLabel }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-full border border-[#d0ddec] bg-white px-4 py-2 text-xs sm:text-[13px] font-semibold text-[#0c4a7e] hover:border-[#00b4c6] transition cursor-pointer shadow-2xs"
      >
        <span>{value}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          onMouseLeave={() => setOpen(false)}
          className="absolute right-0 top-full mt-2 min-w-[160px] rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden z-40"
        >
          {options.map((option) => {
            const isSelected = option === value;
            return (
              <button
                key={option}
                type="button"
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
                className={`block w-full px-4 py-2.5 text-left text-xs sm:text-[13px] border-b border-slate-100 last:border-b-0 transition cursor-pointer ${
                  isSelected
                    ? 'font-bold text-[#0c4a7e] bg-slate-50/70'
                    : 'font-medium text-slate-600 hover:bg-slate-50'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const MOCK_CARDS = [
  { mode: 'full', name: 'Full Mock Test', route: 'full' },
  { mode: 'sectional', name: 'Sectional Mock Test', route: 'sectional' },
  { mode: 'timed_sectional', name: 'Timed Sectional Mock Test', route: 'timed' },
];

function AnalyticsRequestError({ message, onRetry }) {
  return <p role="alert" className="text-sm text-slate-600 dark:text-zinc-300">
    {message}{' '}
    <button type="button" className="cursor-pointer font-semibold underline" onClick={onRetry}>Retry</button>
  </p>;
}

export default function PortalAnalyticsView({ track }) {
  const isCoreMode = track === 'core';
  const [activeTab, setActiveTab] = useState('progress');
  const [questionFilter, setQuestionFilter] = useState('All Questions');
  const [timeframe, setTimeframe] = useState('Last 30 days');
  const [activeSkill, setActiveSkill] = useState('Speaking');
  const filter = activeTab === 'progress' ? 'All Questions' : questionFilter;
  const load = useCallback((signal) => fetchRealtimeAnalytics({ track, timeframe, questionFilter: filter, signal }), [track, timeframe, filter]);
  const { data: realtime, pending, error, refresh } = useStudentLiveData(load);
  const loadActivity = useCallback((signal) => fetchSitePracticeActivity(track, signal), [track]);
  const activity = useStudentLiveData(loadActivity);
  const chartTasks = useMemo(() => performanceChartTasks(track), [track]);
  const timeline = realtime?.analytics?.timeline;
  const skillStatsMap = realtime?.analytics?.skillStats || {};
  const currentSkillStat = skillStatsMap[activeSkill] || {
    score: null,
    attempted: 0,
    totalQuestions: 0,
    timeFormatted: '00:00',
  };

  const scoresMap = realtime?.analytics?.scoresByCode || {};
  const timesMap = realtime?.analytics?.timesByCode || {};
  const liveCommunityTasks = chartTasks.map((task) => ({ ...task, communityCount: activity.data?.[task.code] ?? 0 }));
  const { routes } = getMockTestsDataset(track);
  const activeColor = ANALYTICS_SKILL_COLORS[activeSkill] || '#eb8c44';
  const progressTab = activeTab === 'progress';
  const hasAttempts = realtime?.analytics.attemptCount > 0;
  const practiceError = error && <AnalyticsRequestError message="Could not refresh practice analytics." onRetry={refresh} />;
  const activityError = activity.error && <AnalyticsRequestError message="Could not refresh site-wide practice." onRetry={activity.refresh} />;

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800 flex flex-col font-sans">
      <PTEDashboardHeader />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[#e5f0fa] text-[#0c4a7e] flex items-center justify-center shadow-2xs">
              <BarChart2 className="w-4 h-4" />
            </span>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#0c4a7e]">
              Performance Progress
            </h1>
          </div>

          <Link
            to={isCoreMode ? '/v1/core/dashboard' : '/dashboard'}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs sm:text-[13px] font-semibold text-slate-600 hover:border-[#00b4c6] hover:text-[#0097a7] transition shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Practice Progress</span>
          </Link>
        </div>

        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="inline-flex max-w-full self-start rounded-full border border-slate-200 bg-white p-1 shadow-2xs">
              {GRAPH_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-w-0 cursor-pointer rounded-full px-2.5 py-2 text-xs font-bold transition sm:px-5 sm:text-sm ${
                      isActive
                        ? 'bg-[#38c6bd] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {activeTab === 'score' && (
              <div className="rounded-full bg-[#eef8fc] border border-[#d6ecf7] px-4 py-1.5 text-xs font-medium text-[#0c4a7e] self-start xl:self-auto">
                Average scores from your saved practice attempts
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 self-start xl:self-auto">
              {progressTab ? (
                <div aria-busy={pending} className="flex h-[34px] w-52 items-center justify-center whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs sm:w-56 sm:text-[13px]">
                  {pending ? <Shimmer className="h-2.5 w-40 rounded-full" /> : timeline?.rangeLabel ?? timeframe}
                </div>
              ) : (
                <DropdownPill
                  options={QUESTION_FILTER_OPTIONS}
                  value={questionFilter}
                  onChange={setQuestionFilter}
                  ariaLabel="Filter question set"
                />
              )}

              <DropdownPill
                options={TIMEFRAME_OPTIONS}
                value={timeframe}
                onChange={setTimeframe}
                ariaLabel="Filter analytics timeframe"
              />
            </div>
          </div>

          {pending && <span role="status" className="sr-only">Loading practice analytics</span>}
          {hasAttempts && practiceError}
          <div aria-busy={pending} className={progressTab ? undefined : 'grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12'}>
            <div className="min-w-0 space-y-4 rounded-2xl border border-slate-200/90 p-5 sm:p-6 lg:col-span-9">
              <SkillLegend pending={pending} />
              {pending && !progressTab ? (
                <AnalyticsBarChartSkeleton tasks={chartTasks} mode={activeTab} />
              ) : !hasAttempts ? (
                <AnalyticsChartPlaceholder type={progressTab ? 'progress' : 'tasks'} loading={pending}>
                  {practiceError || <p>No saved practice attempts for this selection.</p>}
                </AnalyticsChartPlaceholder>
              ) : progressTab ? (
                <ProgressAreaChart dates={timeline.dates} seriesBySkill={timeline.seriesBySkill} />
              ) : (
                <TaskVerticalBarChart tasks={chartTasks} mode={activeTab} scoresByCode={scoresMap} timesByCode={timesMap} />
              )}
            </div>

            {activeTab === 'score' && (
              <div className="lg:col-span-3 flex flex-col gap-3.5">
                <div className="grid grid-cols-4 gap-1.5">
                  {SKILL_PILL_LIST.map((skill) => {
                    const selected = activeSkill === skill;
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => setActiveSkill(skill)}
                        style={
                          selected
                            ? { backgroundColor: ANALYTICS_SKILL_COLORS[skill], borderColor: ANALYTICS_SKILL_COLORS[skill] }
                            : undefined
                        }
                        className={`rounded-full py-1.5 px-1 text-[11px] font-semibold border transition truncate cursor-pointer ${
                          selected
                            ? 'text-white shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 rounded-2xl border border-slate-200/90 p-4 flex flex-col justify-between">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold" style={{ color: activeColor }}>
                    <Sparkles className="w-4 h-4" />
                    <span>Score</span>
                  </div>
                  <div className="my-auto pt-2">
                    <HalfCircleGauge
                      centerText={currentSkillStat.score === null ? '—' : String(currentSkillStat.score)}
                      progressRatio={(currentSkillStat.score ?? 0) / 90}
                      arcColor={activeColor}
                      pending={pending}
                    />
                  </div>
                </div>

                <div className="flex-1 rounded-2xl border border-slate-200/90 p-4 flex flex-col justify-between">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold" style={{ color: activeColor }}>
                    <HelpCircle className="w-4 h-4" />
                    <span>Attempted Question</span>
                  </div>
                  <div className="my-auto pt-2">
                    <HalfCircleGauge
                      centerText={realtime ? String(currentSkillStat.attempted) : '—'}
                      subText={realtime ? String(currentSkillStat.totalQuestions) : pending ? '—' : undefined}
                      progressRatio={
                        currentSkillStat.totalQuestions > 0
                          ? currentSkillStat.attempted / currentSkillStat.totalQuestions
                          : 0
                      }
                      arcColor={activeColor}
                      pending={pending}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'time' && (
              <div className="lg:col-span-3 flex flex-col gap-3">
                {TIME_SKILL_META.map(({ key, icon: Icon, iconBg, iconColor }) => {
                  const stat = skillStatsMap[key] || { timeFormatted: '00:00' };
                  return (
                    <div
                      key={key}
                      className="flex-1 rounded-2xl border border-slate-200/90 px-4 py-3.5 flex items-center justify-between gap-3 bg-white"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-9 h-9 rounded-full ${iconBg} ${iconColor} flex items-center justify-center shrink-0`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-slate-700">
                          {key}
                        </span>
                      </div>
                      <div className="text-right leading-tight">
                        <p className="flex h-6 items-center justify-end text-base font-extrabold text-slate-900 sm:h-7 sm:text-lg">
                          {pending ? <Shimmer className="analytics-shimmer h-3.5 w-12 rounded-full" /> : realtime ? stat.timeFormatted : '—'}
                        </p>
                        <p className="text-[11px] font-medium text-slate-400">(MM:SS)</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
          <h2 className="text-base sm:text-lg font-bold text-slate-800 mb-4">Mock Test</h2>
          <div aria-busy={pending} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MOCK_CARDS.map((card) => {
              const stats = realtime?.mockTests[card.mode];
              const pct = stats?.total ? Math.round(stats.done / stats.total * 100) : 0;
              return (
                <Link
                  key={card.name}
                  to={routes[card.route]}
                  className="rounded-xl border border-[#ebd7ed] bg-[#fdf7fd] p-4 sm:p-5 hover:border-fuchsia-400 transition block"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="w-10 h-10 rounded-xl bg-[#f6e3f8] text-[#c026d3] flex items-center justify-center shrink-0">
                      <FileCheck2 className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{card.name}</p>
                      <p className="mt-0.5 flex h-4 items-center text-xs font-medium text-slate-500">
                        {pending ? <Shimmer className="analytics-mock-shimmer h-2.5 w-8 rounded-full" /> : stats ? `${stats.done}/${stats.total}` : '—'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3.5 h-2 rounded-full bg-[#eeddf0] overflow-hidden">
                    {pending ? <Shimmer className="analytics-mock-shimmer size-full rounded-full" /> :
                      <div className="h-full rounded-full bg-[#d946ef]" style={{ width: `${pct}%` }} />}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-800">Total questions practiced in the last 24 hours</h2>
              <p className="mt-1 text-xs text-slate-500">All students · {isCoreMode ? 'PTE Core' : 'PTE Academic / UKVI'}</p>
            </div>
            <SkillLegend pending={activity.pending} />
          </div>

          {activity.pending && <span role="status" className="sr-only">Loading site-wide practice</span>}
          <div aria-busy={activity.pending}>
            {activity.pending ? (
              <AnalyticsBarChartSkeleton tasks={chartTasks} mode="community" />
            ) : activity.data ? <>
              {activityError}
              <Last24HoursCommunityChart tasks={liveCommunityTasks} />
            </> : (
              <AnalyticsChartPlaceholder type="community">
                {activityError}
              </AnalyticsChartPlaceholder>
            )}
          </div>
        </section>
      </main>

      <PTEDashboardTealFooter />
    </div>
  );
}
