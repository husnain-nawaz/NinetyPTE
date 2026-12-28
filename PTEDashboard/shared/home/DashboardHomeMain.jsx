import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Clock,
  FileCheck2,
  FileText,
  Headphones,
  Info,
  Layers,
  Mic,
  Minus,
  PenLine,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Timer,
  Video,
} from 'lucide-react';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import FilterDropdown from '../../../frontend/src/components/common/FilterDropdown';
import { DashboardPromoSlot } from '../../../frontend/src/promotions';
import { APEX_PANEL_PATH } from '../../../backend/shared/apexPanel.js';
import { hasDashboardPermission } from '../../../backend/shared/dashboardPermissions.js';
import { HOME_PRACTICE_DAYS } from '../../../backend/shared/dashboardPreferences.js';
import SubscriptionOfferCard from '../subscription/SubscriptionOfferCard';
import { DashboardLoadingLabel, DashboardMetric, DashboardProgressBar, DASHBOARD_RING_SHIMMER } from './DashboardMetric';
import { DashboardVideoEmpty, DashboardVideoSkeleton, DashboardVideoTile } from '../videos/DashboardVideos';

const PRACTICE_PERIODS = [...Object.keys(HOME_PRACTICE_DAYS), 'All'].map((value) => [value, value]);

const SKILL_ICON = {
  Speaking: Mic,
  Writing: PenLine,
  Reading: BookOpen,
  Listening: Headphones,
};

const QUICK_TOOL_ICON = {
  predictions: FileText,
  strategy: Video,
  vocab: BookOpen,
  feedback: Award,
  compatibility: Puzzle,
  'full-mock': FileCheck2,
  'sectional-mock': Layers,
  'timed-mock': Timer,
};

function DonutRing({ pending, pct }) {
  if (pending) return <Shimmer className={`size-12 ${DASHBOARD_RING_SHIMMER}`} />;

  const radius = 15;

  return (
    <svg className="w-12 h-12 -rotate-90 shrink-0" viewBox="0 0 38 38" aria-hidden="true">
      <circle
        cx="19"
        cy="19"
        r={radius}
        fill="none"
        stroke="var(--home-track)"
        strokeWidth="4.5"
      />
      <circle
        cx="19"
        cy="19"
        r={radius}
        fill="none"
        stroke="var(--home-accent)"
        strokeWidth="4.5"
        pathLength={100}
        strokeDasharray="100"
        className="home-ring-fill"
        style={{ '--home-ring-offset': 100 - pct }}
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Parameterized left main column shared by PTEAcademic and PTECore home dashboards.
 */
export default function DashboardHomeMain({
  track,
  data,
  realtime = null,
  pending,
  error,
  timeframe = 'All',
  onTimeframeChange,
  onRefreshRealtime,
  onSelectVideo,
  content,
  contentPending,
  contentError,
  onRefreshContent,
}) {
  const user = useStoredAuthUser();
  const isCoreMode = track === 'core';
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSkillTab, setActiveSkillTab] = useState('Speaking');
  const [activeGuideTab, setActiveGuideTab] = useState(data.guideTabs[0]);
  const [openFaqIdx, setOpenFaqIdx] = useState(null);

  const liveTopSummaryStats = useMemo(() => {
    const liveMap = realtime?.topSummaryCounts || {};
    return data.topSummaryStats.map((stat) => {
      const live = liveMap[stat.key];
      return {
        ...stat,
        count: live?.count,
        pct: live?.pct,
      };
    });
  }, [data.topSummaryStats, realtime]);

  const liveTodaysSkills = useMemo(() => {
    const liveMap = realtime?.todaysSkills || {};
    return Object.keys(data.practiceTasks).map((key) => {
      const live = liveMap[key.toLowerCase()];
      return { key, time: live?.totalSeconds, practiced: live?.practiced,
        avgScore: live?.avgScore != null || live?.practiced === 0 ? live.avgScoreNum : null, scorePct: live?.scorePct ?? 0 };
    });
  }, [data.practiceTasks, realtime]);

  const visibleSkillTasks = useMemo(() => {
    const tasks = data.practiceTasks[activeSkillTab] || [];
    const skill = activeSkillTab.toLowerCase();
    const liveTasks = tasks.map((item) => {
      const slug = String(item.to || '').split('/').filter(Boolean).pop() || '';
      const progress = realtime?.practiceByTask?.[`${skill}:${slug}`];
      return {
        ...item,
        done: progress?.done,
        total: progress?.total,
      };
    });
    const q = searchQuery.trim().toLowerCase();
    if (!q) return liveTasks;
    return liveTasks.filter((item) => item.name.toLowerCase().includes(q));
  }, [activeSkillTab, data.practiceTasks, realtime, searchQuery]);

  const liveMockCards = useMemo(() => {
    const mockMap = realtime?.mockTests || {};
    return data.mockTestCards.map((card) => {
      const lower = card.name.toLowerCase();
      const key = lower.includes('timed') ? 'timed_sectional' : lower.includes('sectional') ? 'sectional' : 'full';
      const stats = mockMap[key];
      return { ...card, done: stats?.done, total: stats?.total };
    });
  }, [data.mockTestCards, realtime]);

  const todayAvgNum = realtime?.todayAverageScoreNum || 0;
  const todayAvgScore = realtime?.todayAverageScore != null || realtime?.todayTotalCount === 0 ? todayAvgNum : null;
  const todayAvgTime = realtime?.todayAverageTimeSec;
  const todayTimeActive = (realtime?.todayAverageTimeSec || 0) > 0;
  const lastUpdatedText = realtime?.lastUpdatedLabel;

  const currentFaqs = data.guideFaqs[activeGuideTab] || [];
  const videoPath = isCoreMode ? '/v1/core/youtube-videos' : '/v1/youtube-videos/1?portalTrack=academic';
  const videos = content?.videos?.slice(0, 6) || [];

  return (
    <div data-event-dashboard-content className="space-y-5">
      {/* Admin-managed Promotional Offer Banners */}
      <DashboardPromoSlot placement="dashboard-banner" fallback={
        <SubscriptionOfferCard buyPath={isCoreMode ? '/v1/core/buy-subscription' : '/v1/buy-subscription'} />
      } />

      {/* 1. Pill Switcher + Search Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="home-panel grid w-full grid-cols-2 gap-1 p-1 sm:w-auto">
          <Link
            to={isCoreMode ? '/v1/core/dashboard' : '/dashboard'}
            aria-current="page" className="home-button home-primary px-2 text-center text-xs sm:px-4 sm:text-sm"
          >
            Practice Progress
          </Link>
          <Link
            to={isCoreMode ? '/v1/core/analytics' : '/v1/analytics'}
            className="home-button home-accent-ink px-2 text-center text-xs hover:bg-(--home-subtle) sm:px-4 sm:text-sm"
          >
            Performance Progress
          </Link>
        </div>

        <div className="relative w-full sm:max-w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            aria-label="Filter practice tasks"
            className="home-panel min-h-12 w-full pr-4 pl-10 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary"
          />
        </div>
      </div>

      {error && !realtime && <div role="status" className="home-panel home-muted flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
        <span>Practice progress could not be loaded.</span>
        <button type="button" onClick={onRefreshRealtime} className="home-button home-secondary">Retry</button>
      </div>}

      {/* 2. Top 5 Question Bank Donut Summary Cards */}
      <div data-event-dashboard-stats aria-busy={pending} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {liveTopSummaryStats.map((stat) => (
          <button
            key={stat.key}
            type="button"
            onClick={() => setActiveSkillTab(stat.targetTab)}
            className="home-panel flex min-h-28 min-w-0 cursor-pointer flex-col justify-between gap-2 px-3 py-3.5 text-left last:col-span-2 hover:border-theme-primary focus-visible:outline-2 focus-visible:outline-theme-primary sm:px-4 sm:last:col-span-1 xl:min-h-32 xl:py-4"
          >
            <p className="home-muted min-h-5 text-xs leading-tight font-semibold sm:text-sm"><DashboardLoadingLabel pending={pending}>{stat.label}</DashboardLoadingLabel></p>
            <div className="flex min-w-0 items-end justify-between gap-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="home-accent-ink text-lg leading-tight font-bold tabular-nums sm:text-xl min-[1450px]:text-[1.4rem]">
                  <DashboardMetric pending={pending} value={stat.count} format="count" className="w-[4ch]" />
                </span>
                {(pending || stat.pct != null) && (
                  <span className="home-colored-well rounded-md px-1.5 py-0.5 text-[11px] font-semibold">
                    <DashboardMetric pending={pending} value={stat.pct} format="percent" />
                  </span>
                )}
              </div>
              <DonutRing pending={pending} pct={stat.pct ?? 0} />
            </div>
          </button>
        ))}
      </div>

      {/* 3. Today's Progress */}
      <section className="home-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="text-lg font-bold sm:text-xl">
            <DashboardLoadingLabel pending={pending}>Today&apos;s Progress</DashboardLoadingLabel>
          </h2>
          <Link
            to={isCoreMode ? '/v1/core/practice-history' : '/v1/practice-history'}
            className={`home-button relative ${pending ? 'home-secondary' : 'home-primary'}`}
          >
            <span className={pending ? 'opacity-0' : ''}>Show Full Practice History</span>
            {pending && <Shimmer className="pointer-events-none absolute inset-0 rounded-[inherit]" />}
          </Link>
        </div>

        <div aria-busy={pending} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {liveTodaysSkills.map((skill) => {
            const Icon = SKILL_ICON[skill.key];
            return (
              <div
                key={skill.key}
                data-home-skill={skill.key}
                className="home-tile home-tinted space-y-4 rounded-xl p-3.5 sm:p-4 xl:space-y-5 xl:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {pending ? <Shimmer className="size-8 shrink-0 rounded-lg" /> : <span className="home-colored-well grid size-8 shrink-0 place-items-center rounded-lg"><Icon aria-hidden="true" className="size-4" /></span>}
                    <span className="text-sm font-bold"><DashboardLoadingLabel pending={pending}>{skill.key}</DashboardLoadingLabel></span>
                  </div>
                  <div className={`home-muted flex items-center gap-2 text-xs font-medium${pending ? '' : ' home-skill-meta'}`}>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      {pending ? <Shimmer className="size-3.5 shrink-0 rounded-full" /> : <Clock aria-hidden="true" className="size-3.5 shrink-0" />}
                      <span className="min-w-[5ch] tabular-nums"><DashboardMetric pending={pending} value={skill.time} format="time" className="w-[5ch]" /></span>
                    </span>
                    <span className="h-3 border-l border-(--home-edge)" />
                    <span><DashboardLoadingLabel pending={pending}>Practiced</DashboardLoadingLabel>{' '}<DashboardMetric pending={pending} value={skill.practiced} format="count" className="w-[2ch]" /></span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="home-muted shrink-0 text-xs font-medium sm:text-[13px]">
                    <DashboardLoadingLabel pending={pending}>Average Score</DashboardLoadingLabel>{' '}<strong className="inline-block min-w-[5ch] tabular-nums">
                      <DashboardMetric pending={pending} value={skill.avgScore} format="score" fallback={realtime ? 'No score' : null} className="w-[5ch]" />
                    </strong>
                  </span>
                  <DashboardProgressBar pending={pending} pct={skill.scorePct} className="home-progress-track flex-1" fillClassName="home-progress-fill transition-all" />
                </div>
              </div>
            );
          })}
        </div>

        <div aria-busy={pending} className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div className="home-tile flex items-center justify-between rounded-xl p-4 sm:p-5">
            <div>
              <div className="home-muted flex items-center gap-2 text-xs font-medium sm:text-sm">
                {pending ? <Shimmer className="size-4" /> : <Award className="home-accent-ink size-4" />}
                <DashboardLoadingLabel pending={pending}>Total Average Score</DashboardLoadingLabel>
              </div>
              <p className="mt-2 min-h-8 text-2xl font-bold tabular-nums">
                <DashboardMetric pending={pending} value={todayAvgScore} format="score" fallback={realtime ? 'No score' : null} className="w-[5ch]" />
              </p>
            </div>
            <DonutRing pending={pending} pct={Math.round((todayAvgNum / 90) * 100)} />
          </div>

          <div className="home-tile flex items-center justify-between rounded-xl p-4 sm:p-5">
            <div>
              <div className="home-muted flex items-center gap-2 text-xs font-medium sm:text-sm">
                {pending ? <Shimmer className="size-4" /> : <Clock className="home-accent-ink size-4" />}
                <DashboardLoadingLabel pending={pending}>Average Practice Time</DashboardLoadingLabel>
              </div>
              <p className="mt-2 min-h-8 text-2xl font-bold tabular-nums">
                <DashboardMetric pending={pending} value={todayAvgTime} format="time" className="w-[5ch]" />
              </p>
            </div>
            <DonutRing pending={pending} pct={todayTimeActive ? 100 : 0} />
          </div>
        </div>
      </section>

      {/* 4. Practice Progress Task Breakdown Card */}
      <section className="home-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="text-lg font-bold sm:text-xl">Practice Progress</h2>
          <div className="home-muted flex flex-wrap items-center gap-2 text-xs sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onRefreshRealtime?.();
              }}
              title="Refresh practice progress"
              aria-label="Refresh practice progress" className="home-icon-button home-secondary"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <span role="status">
              {pending ? <>
                <span className="sr-only">Loading practice progress</span>
                <span aria-hidden="true">Last updated on <DashboardMetric pending className="w-20" /></span>
              </> : lastUpdatedText && `Last updated on ${lastUpdatedText}`}
            </span>
            <FilterDropdown hideLabel label="Select practice timeframe" options={PRACTICE_PERIODS} value={timeframe}
              onChange={onTimeframeChange} fieldClassName="home-button home-secondary min-w-24" />
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 border-b border-(--home-edge) pb-3 sm:grid-cols-4 sm:gap-3">
          {Object.keys(data.practiceTasks).map((skillName) => {
            const Icon = SKILL_ICON[skillName];
            const isActive = activeSkillTab === skillName;

            return (
              <button
                key={skillName}
                type="button"
                onClick={() => setActiveSkillTab(skillName)}
                data-home-skill={skillName}
                aria-pressed={isActive} className={`home-button min-w-0 justify-start px-2 ${isActive ? 'home-selected' : 'home-secondary'}`}
              >
                <span className={`grid size-6 shrink-0 place-items-center rounded-md ${isActive ? 'home-colored-well' : 'home-muted'}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold">{skillName}</span>
              </button>
            );
          })}
        </div>

        {visibleSkillTasks.length > 0 ? (
          <div aria-busy={pending} data-home-skill={activeSkillTab} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleSkillTasks.map((task) => {
              const pct = task.done > 0 && task.total > 0
                ? Math.max(4, Math.min(100, Math.round((task.done / task.total) * 100)))
                : 0;
              return (
                <Link
                  key={task.name}
                  to={task.to}
                  className="home-tile group block rounded-xl p-4 transition hover:border-(--home-tone)"
                >
                  <p className="text-sm font-semibold group-hover:underline">
                    <DashboardLoadingLabel pending={pending}>{task.name}</DashboardLoadingLabel>
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <span className="home-muted w-20 shrink-0 text-xs font-semibold tabular-nums">
                      <DashboardMetric pending={pending} value={task.done} total={task.total} format="progress" className="w-[7ch]" />
                    </span>
                    <DashboardProgressBar pending={pending} pct={pct} className="home-progress-track flex-1" fillClassName="home-progress-fill" />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-slate-500">
            No {activeSkillTab} tasks matching &ldquo;{searchQuery}&rdquo;.
          </p>
        )}
      </section>

      {/* 5. Mock Test Progress Row */}
      <section className="home-panel p-4 sm:p-6">
        <h2 className="mb-4 text-lg font-bold sm:text-xl"><DashboardLoadingLabel pending={pending}>Mock Test</DashboardLoadingLabel></h2>
        {realtime && realtime.mockTests == null && <p role="status" className="home-muted mb-3 text-sm">Mock test progress is temporarily unavailable.</p>}
        <div aria-busy={pending} data-home-tone="orchid" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {liveMockCards.map((card) => {
            const pct =
              card.done > 0 && card.total > 0
                ? Math.max(4, Math.min(100, Math.round((card.done / card.total) * 100)))
                : 0;
            return (
              <Link
                key={card.name}
                to={card.to}
                className="home-tile home-tinted block rounded-xl p-4 transition hover:border-(--home-tone) sm:p-5"
              >
                <div className="flex items-center gap-3.5">
                  {pending ? <Shimmer className="size-10 shrink-0 rounded-xl" /> : <span className="home-colored-well grid size-10 shrink-0 place-items-center rounded-xl"><FileCheck2 aria-hidden="true" className="size-5" /></span>}
                  <div>
                    <p className="text-sm font-semibold"><DashboardLoadingLabel pending={pending}>{card.name}</DashboardLoadingLabel></p>
                    <p className="home-muted mt-0.5 min-h-4 text-xs font-medium">
                      <DashboardMetric pending={pending} value={card.done} total={card.total} format="progress" className="w-[5ch]" />
                    </p>
                  </div>
                </div>
                <DashboardProgressBar pending={pending} pct={pct} className="home-progress-track mt-3.5" fillClassName="home-progress-fill" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* 6. 8-Tile Quick Tools Grid */}
      <section className="home-panel p-4 sm:p-6" aria-label="Practice tools">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {data.quickToolTiles.map((tile) => {
            const TileIcon = QUICK_TOOL_ICON[tile.key] || FileText;
            return (
              <Link
                key={tile.key}
                to={tile.to}
                className="home-tile home-tinted flex min-h-24 flex-col gap-3 rounded-xl p-3.5 transition hover:border-theme-primary sm:p-4"
              >
                <span className="home-colored-well grid size-9 place-items-center rounded-lg">
                  <TileIcon className="w-5 h-5" />
                </span>
                <span className="text-sm font-semibold">{tile.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="home-panel p-4 sm:p-6" aria-busy={contentPending}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold sm:text-xl">{isCoreMode ? 'PTE Core Video Guide' : 'PTE Video Guide'}</h2>
          <div className="flex flex-wrap gap-2">
            {hasDashboardPermission(user, 'dashboard-content') && <Link className="home-button home-secondary" to={APEX_PANEL_PATH + '?view=dashboard-content'}>Manage videos</Link>}
            <Link className="home-button home-secondary" to={videoPath}>View all</Link>
          </div>
        </div>
        {contentPending || videos.length ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {contentPending ? Array.from({ length: 4 }, (_, index) => <DashboardVideoSkeleton key={index} compact />)
            : videos.map((video) => <DashboardVideoTile key={video.id} video={video} onSelect={onSelectVideo} compact />)}
        </div> : contentError ? <div className="home-muted flex flex-wrap items-center gap-3 text-sm" role="status">
          <p>Video guides could not be loaded.</p><button type="button" onClick={onRefreshContent} className="home-button home-secondary">Retry</button>
        </div> : <DashboardVideoEmpty className="min-h-44" />}
      </section>

      {/* 8. PTE Guide Tabs + FAQ Accordion */}
      <section className="home-panel p-4 sm:p-6">
        <h2 className="mb-4 text-lg font-bold sm:text-xl">
          {isCoreMode ? 'PTE Core Guide' : 'PTE Guide'}
        </h2>

        <div className="flex flex-wrap items-center gap-2.5 mb-5">
          {data.guideTabs.map((tab) => {
            const isActive = activeGuideTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setActiveGuideTab(tab);
                  setOpenFaqIdx(null);
                }}
                aria-pressed={isActive} className={`home-button ${isActive ? 'home-selected' : 'home-secondary'}`}
              >
                <Info className="w-3.5 h-3.5" />
                <span>{tab}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {currentFaqs.map((faq, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={faq.q} className="home-tile overflow-hidden rounded-xl">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen} className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <Minus className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <Plus className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="home-muted border-t border-(--home-edge) px-4 pt-2 pb-4 text-sm leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
