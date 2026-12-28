import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  ChevronDown,
  Clock,
  FileCheck2,
  FileText,
  Headphones,
  Info,
  Layers,
  Mic,
  Minus,
  PenLine,
  Play,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Timer,
  Video,
} from 'lucide-react';
import { usePortal } from '../portalContext';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DashboardPromoSlot } from '../../../frontend/src/promotions';
import SubscriptionOfferCard from '../subscription/SubscriptionOfferCard';
import { DashboardMetric, DashboardProgressBar, DASHBOARD_RING_SHIMMER } from './DashboardMetric';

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

function DonutRing({ pending, pct, darkMode = false }) {
  if (pending) return <Shimmer className={`size-12 ${DASHBOARD_RING_SHIMMER}`} />;

  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <svg className="w-12 h-12 -rotate-90 shrink-0" viewBox="0 0 38 38" aria-hidden="true">
      <circle
        cx="19"
        cy="19"
        r={radius}
        fill="none"
        stroke={darkMode ? '#272e3a' : '#dbe7f3'}
        strokeWidth="4.5"
      />
      <circle
        cx="19"
        cy="19"
        r={radius}
        fill="none"
        stroke={darkMode ? '#38bdf8' : '#0c4a7e'}
        strokeWidth="4.5"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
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
}) {
  const { portalDarkMode: darkMode } = usePortal();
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
        count: live?.count.toLocaleString(),
        pct: live?.pct,
      };
    });
  }, [data.topSummaryStats, realtime]);

  const liveTodaysSkills = useMemo(() => {
    const liveMap = realtime?.todaysSkills || {};
    return data.todaysSkills.map((skill) => {
      const live = liveMap[skill.key.toLowerCase()];
      return { ...skill, time: live?.time, practiced: live?.practiced,
        avgScore: live?.avgScore, scorePct: live?.scorePct ?? 0 };
    });
  }, [data.todaysSkills, realtime]);

  const visibleSkillTasks = useMemo(() => {
    const tasks = data.practiceTasks[activeSkillTab] || [];
    const skill = activeSkillTab.toLowerCase();
    const liveTasks = tasks.map((item) => {
      const slug = String(item.to || '').split('/').filter(Boolean).pop() || '';
      const progress = realtime?.practiceByTask?.[`${skill}:${slug}`];
      return {
        ...item,
        done: progress?.done ?? 0,
        total: progress?.total ?? 0,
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
      return stats ? { ...card, done: stats.done, total: stats.total } : { ...card, done: 0, total: 0 };
    });
  }, [data.mockTestCards, realtime]);

  const todayAvgNum = realtime?.todayAverageScoreNum || 0;
  const todayAvgLabel = realtime?.todayAverageScore;
  const todayAvgTime = realtime?.todayAverageTime;
  const todayTimeActive = (realtime?.todayAverageTimeSec || 0) > 0;
  const lastUpdatedText = realtime?.lastUpdatedLabel;

  const currentFaqs = data.guideFaqs[activeGuideTab] || [];

  return (
    <div data-event-dashboard-content className="space-y-5">
      {/* Admin-managed Promotional Offer Banners */}
      <DashboardPromoSlot placement="dashboard-banner" fallback={
        <SubscriptionOfferCard buyPath={isCoreMode ? '/v1/core/buy-subscription' : '/v1/buy-subscription'} />
      } />

      {/* 1. Pill Switcher + Search Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-2xs self-start">
          <Link
            to={isCoreMode ? '/v1/core/dashboard' : '/dashboard'}
            className="px-6 py-2 rounded-full text-xs sm:text-sm font-bold bg-[#2cc9ba] text-white shadow-xs"
          >
            Practice Progress
          </Link>
          <Link
            to={isCoreMode ? '/v1/core/analytics' : '/v1/analytics'}
            className="px-6 py-2 rounded-full text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-900 transition"
          >
            Performance Progress
          </Link>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            aria-label="Filter practice tasks"
            className="w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-cyan-400 shadow-2xs"
          />
        </div>
      </div>

      {/* 2. Top 5 Question Bank Donut Summary Cards */}
      <div data-event-dashboard-stats aria-busy={pending} className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {liveTopSummaryStats.map((stat) => (
          <button
            key={stat.key}
            type="button"
            onClick={() => setActiveSkillTab(stat.targetTab)}
            className="text-left bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs hover:border-cyan-400 transition flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500 leading-snug">{stat.label}</p>
              <div className="mt-2.5 flex min-h-7 items-baseline gap-1.5">
                <span className="text-lg font-extrabold text-slate-900">
                  <DashboardMetric pending={pending} value={stat.count} className="w-[4ch]" />
                </span>
                {(pending || stat.pct != null) && (
                  <span className="text-xs font-bold text-[#0c4a7e]">
                    <DashboardMetric pending={pending} value={`${stat.pct}%`} />
                  </span>
                )}
              </div>
            </div>
            <DonutRing pending={pending} pct={stat.pct ?? 0} darkMode={darkMode} />
          </button>
        ))}
      </div>

      {/* 3. Today's Progress */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="text-base sm:text-lg font-bold text-slate-800">
            Today&apos;s Progress
          </h2>
          <Link
            to={isCoreMode ? '/v1/core/practice-history' : '/v1/practice-history'}
            className="rounded-full bg-[#0d5488] hover:bg-[#093e66] text-white px-5 py-2 text-xs font-bold transition shadow-2xs inline-block"
          >
            Show Full Practice History
          </Link>
        </div>

        <div aria-busy={pending} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {liveTodaysSkills.map((skill) => {
            const Icon = SKILL_ICON[skill.key];
            return (
              <div
                key={skill.key}
                className={`rounded-xl border ${skill.border} ${skill.bg} p-4 sm:p-5 space-y-4`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-[18px] h-[18px] ${skill.iconColor}`} />
                    <span className="text-sm font-bold text-slate-800">{skill.key}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-slate-500 font-medium">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className="min-w-[5ch] tabular-nums"><DashboardMetric pending={pending} value={skill.time} className="w-[5ch]" /></span>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span>Que Practiced: <DashboardMetric pending={pending} value={skill.practiced} className="w-[2ch]" /></span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs sm:text-[13px] font-medium text-slate-600 shrink-0">
                    Average Score: <strong className="inline-block min-w-[5ch] text-slate-800 tabular-nums">
                      <DashboardMetric pending={pending} value={skill.avgScore} className="w-[5ch]" />
                    </strong>
                  </span>
                  <DashboardProgressBar pending={pending} pct={skill.scorePct} className="flex-1 bg-slate-300/70" fillClassName="bg-[#00a8b5] transition-all" />
                </div>
              </div>
            );
          })}
        </div>

        <div aria-busy={pending} className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4 sm:p-5 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-500">
                <Award className="w-4 h-4 text-[#00a8b5]" />
                <span>Total Average Score</span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                <DashboardMetric pending={pending} value={todayAvgLabel} className="w-[5ch]" />
              </p>
            </div>
            <DonutRing pending={pending} pct={Math.round((todayAvgNum / 90) * 100)} darkMode={darkMode} />
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4 sm:p-5 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-500">
                <Clock className="w-4 h-4 text-[#2cc9ba]" />
                <span>Average Practice Time</span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                <DashboardMetric pending={pending} value={todayAvgTime} className="w-[5ch]" />
              </p>
            </div>
            <DonutRing pending={pending} pct={todayTimeActive ? 100 : 0} darkMode={darkMode} />
          </div>
        </div>
      </section>

      {/* 4. Practice Progress Task Breakdown Card */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="text-base sm:text-lg font-bold text-slate-800">Practice Progress</h2>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onRefreshRealtime?.();
              }}
              title="Refresh practice progress"
              className="w-7 h-7 rounded-full border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <span role="status">
              {pending ? <>
                <span className="sr-only">Loading practice progress</span>
                <span aria-hidden="true">Last updated on <DashboardMetric pending className="w-20" /></span>
              </> : error ? 'Could not load practice progress.' : lastUpdatedText && `Last updated on ${lastUpdatedText}`}
            </span>
            <div className="relative">
              <select
                value={timeframe}
                onChange={(e) => onTimeframeChange?.(e.target.value)}
                aria-label="Select practice timeframe"
                className="appearance-none rounded-full border border-slate-200 bg-white pl-3.5 pr-8 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value="All">All</option>
                <option value="Weekly">Last 7 Days</option>
                <option value="Monthly">Last 30 Days</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 border-b border-slate-100 pb-3.5 mb-5">
          {Object.keys(data.skillTabMeta).map((skillName) => {
            const Icon = SKILL_ICON[skillName];
            const meta = data.skillTabMeta[skillName];
            const isActive = activeSkillTab === skillName;

            return (
              <button
                key={skillName}
                type="button"
                onClick={() => setActiveSkillTab(skillName)}
                className={`flex items-center gap-3 pb-3 border-b-2 transition cursor-pointer ${
                  isActive
                    ? `${meta.underlineColor} text-slate-900`
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    isActive ? `${meta.badgeBg} text-white` : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold">{skillName}</span>
              </button>
            );
          })}
        </div>

        {visibleSkillTasks.length > 0 ? (
          <div aria-busy={pending} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleSkillTasks.map((task) => {
              const pct = task.done > 0 && task.total > 0
                ? Math.max(4, Math.min(100, Math.round((task.done / task.total) * 100)))
                : 0;
              const meta = data.skillTabMeta[activeSkillTab];
              return (
                <Link
                  key={task.name}
                  to={task.to}
                  className="group rounded-xl border border-slate-200 bg-white p-4 hover:border-cyan-400 transition block"
                >
                  <p className="text-sm font-semibold text-slate-800 group-hover:text-[#0097a7]">
                    {task.name}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-500 w-20 shrink-0 tabular-nums">
                      <DashboardMetric pending={pending} value={realtime ? `${task.done}/${task.total}` : null} className="w-[7ch]" />
                    </span>
                    <DashboardProgressBar pending={pending} pct={pct} className="flex-1 bg-slate-100" fillClassName={meta.barColor} />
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
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <h2 className="text-base sm:text-lg font-bold text-slate-800 mb-4">Mock Test</h2>
        <div aria-busy={pending} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {liveMockCards.map((card) => {
            const pct =
              card.done === 0 || card.total === 0
                ? 0
                : Math.max(4, Math.min(100, Math.round((card.done / card.total) * 100)));
            return (
              <Link
                key={card.name}
                to={card.to}
                className="rounded-xl border border-[#ebd7ed] bg-[#fdf7fd] p-4 sm:p-5 hover:border-fuchsia-400 transition block"
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-[#f6e3f8] text-[#c026d3] flex items-center justify-center shrink-0">
                    <FileCheck2 className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{card.name}</p>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                      <DashboardMetric pending={pending} value={realtime ? `${card.done}/${card.total}` : null} className="w-[5ch]" />
                    </p>
                  </div>
                </div>
                <DashboardProgressBar pending={pending} pct={pct} className="mt-3.5 bg-[#eeddf0]" fillClassName="bg-[#d946ef]" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* 6. 8-Tile Quick Tools Grid */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {data.quickToolTiles.map((tile) => {
            const TileIcon = QUICK_TOOL_ICON[tile.key] || FileText;
            return (
              <Link
                key={tile.key}
                to={tile.to}
                className="rounded-xl border border-[#dbe8f5] bg-white p-4 sm:p-5 hover:border-[#00b4c6] hover:bg-cyan-50/20 transition flex flex-col gap-3.5"
              >
                <span className="w-9 h-9 rounded-lg bg-[#eff6fd] text-[#0d5488] flex items-center justify-center">
                  <TileIcon className="w-5 h-5" />
                </span>
                <span className="text-sm font-semibold text-slate-700">{tile.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 7. PTE Video Guide */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base sm:text-lg font-bold text-slate-800">
            {isCoreMode ? 'PTE Core Video Guide' : 'PTE Video Guide'}
          </h2>
          <Link
            to={isCoreMode ? '/v1/core/youtube-videos' : '/v1/youtube-videos/1'}
            className="rounded-full border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-600 hover:border-cyan-400 hover:text-[#0097a7]"
          >
            View All
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {data.videoGuides.map((video) => (
            <button
              key={video.id}
              type="button"
              onClick={() => onSelectVideo(video)}
              className="group flex items-center gap-3.5 text-left rounded-xl p-1.5 hover:bg-slate-50 transition cursor-pointer"
            >
              <div
                className={`relative w-40 h-24 sm:w-44 shrink-0 rounded-xl overflow-hidden bg-gradient-to-br ${video.bg} p-2.5 flex flex-col justify-between text-white shadow-2xs`}
              >
                <div className="flex items-center justify-between text-[9px] font-black tracking-wider uppercase">
                  <span className="text-cyan-300">ninetypte</span>
                  <span className="bg-black/50 px-1.5 py-0.5 rounded">{video.duration}</span>
                </div>
                <div className="leading-tight">
                  <p className="text-[10.5px] font-black uppercase text-white/95 line-clamp-1">
                    {video.tagTop}
                  </p>
                  <span
                    className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${video.badgeBg}`}
                  >
                    {video.tagHighlight}
                  </span>
                </div>
                <span className="absolute inset-0 flex items-center justify-center bg-black/15 group-hover:bg-black/30 transition">
                  <span className="w-8 h-6 rounded-md bg-red-600 text-white flex items-center justify-center shadow-sm">
                    <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                  </span>
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800 leading-snug line-clamp-2 group-hover:text-[#0097a7]">
                  {video.title}
                </p>
                <p className="text-xs text-slate-400 mt-1.5">{video.timeAgo}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 8. PTE Guide Tabs + FAQ Accordion */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <h2 className="text-base sm:text-lg font-bold text-slate-800 mb-4">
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
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-[13px] font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-[#38c6bd] text-white shadow-xs'
                    : 'bg-[#f4f8fc] text-slate-600 hover:bg-slate-100'
                }`}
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
              <div key={faq.q} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <Minus className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <Plus className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 pt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed border-t border-slate-100">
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
