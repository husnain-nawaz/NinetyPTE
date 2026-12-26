import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { BookOpen, Cpu, CreditCard, Headphones, Megaphone, Mic, Newspaper, Palette, PenTool, PlusCircle } from 'lucide-react';
import { APEX_PANEL_NAME } from '../../backend/shared/apexPanel.js';
import { LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { usePromotions } from '../../frontend/src/promotions';
import { DEFAULT_THEME, useTheme } from '../../frontend/src/theme';
import { DASHBOARD_PLUGINS } from '../plugins/dashboardPlugins';

const ICONS = {
  speaking: Mic,
  writing: PenTool,
  reading: BookOpen,
  listening: Headphones,
};
const SHORTCUTS = [
  { id: 'payments', label: 'Payments', Icon: CreditCard },
  { id: 'blog', label: 'Blog', Icon: Newspaper },
  ...['analytics', 'power-seo'].map((id) => ({ id, ...DASHBOARD_PLUGINS[id] })),
];

/**
 * ApexPanel overview showing question bank totals by skill and track, with shortcuts into tasks.
 */
export default function ApexPanelOverview({
  darkMode,
  canUse,
  summaryCounts,
  summaryLoading,
  questionTrack,
  questionGroups,
  aiStatus,
  onSelectTask,
  onSelectAiScoring,
  onSelectView,
  onSelectPromotions,
  onSelectTheme,
}) {
  const { promotions, promotionsLoading, promotionsAvailable } = usePromotions();
  const { activeTheme } = useTheme();
  const activePromoCount = (promotions || []).filter((item) => item.enabled).length;
  const sumRows = (rows = []) => rows.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const totalAcad = summaryCounts ? sumRows(summaryCounts.academic) : null;
  const totalCore = summaryCounts ? sumRows(summaryCounts.core) : null;

  const countForSkill = (skill) =>
    summaryCounts ? sumRows((summaryCounts[questionTrack] || []).filter((row) => row.skill === skill)) : null;

  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c] p-5'
    : 'rounded-2xl border border-slate-200 bg-white p-5';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ApexPanelPageHeading className={`text-xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            {APEX_PANEL_NAME}
          </ApexPanelPageHeading>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Manage Academic & Core sample practice questions, audio files, and Gemini AI scoring from dedicated databases.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {SHORTCUTS.filter(({ id }) => canUse(id)).map(({ id, Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectView(id)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 transition hover:border-cyan-500 hover:text-cyan-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-cyan-400 dark:hover:text-cyan-300"
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </button>
          ))}
        </div>
      </div>

      <div data-event-admin-metrics className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-2">
          <div className={cardClass}>
            <p className="text-[11px] font-bold uppercase text-cyan-500">PTE Academic Bank</p>
            <p aria-busy={summaryLoading} className={`mt-2 min-h-8 text-2xl font-black tabular-nums ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              <LoadingNumber loading={summaryLoading} value={totalAcad?.toLocaleString()} fallback="Unavailable" className="w-16 max-w-full" />
            </p>
            <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              u340392193_npte_q_acad
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-[11px] font-bold uppercase text-cyan-500">PTE Core Bank</p>
            <p aria-busy={summaryLoading} className={`mt-2 min-h-8 text-2xl font-black tabular-nums ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              <LoadingNumber loading={summaryLoading} value={totalCore?.toLocaleString()} fallback="Unavailable" className="w-16 max-w-full" />
            </p>
            <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              u340392193_npte_q_core
            </p>
          </div>
        </div>
        {canUse('ai-scoring') && <button
          type="button"
          onClick={onSelectAiScoring}
          className={`${cardClass} text-left hover:border-cyan-500/60 transition cursor-pointer`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase text-cyan-500">AI Scoring Engine</p>
            <Cpu className="w-4 h-4 text-cyan-500" />
          </div>
          <p className={`mt-2 min-h-6 text-base font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            {aiStatus !== undefined && (aiStatus?.model || 'gemini-3.5-flash-lite')}
          </p>
          <p className={`mt-1 min-h-4 text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            {aiStatus !== undefined && (aiStatus?.configured ? 'Active · Free Tier Ready' : aiStatus ? 'Configure GEMINI_API_KEY' : 'Status unavailable')}
          </p>
        </button>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {canUse('promotions') && <button
          type="button"
          onClick={onSelectPromotions}
          className={`${cardClass} text-left hover:border-cyan-500/60 transition cursor-pointer flex items-center justify-between gap-4`}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase text-cyan-500">Promotional Modals &amp; Banners</p>
            <p className={`mt-1 min-h-6 text-base font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              <LoadingNumber loading={promotionsLoading && !promotionsAvailable}
                value={promotionsAvailable ? `${activePromoCount} Active · ${promotions.length} Saved` : null}
                fallback="Unavailable" className="w-24 max-w-full" />
            </p>
            <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              Create offer banners, popups for any/specific page, countdown timers &amp; image embeds.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 shrink-0 px-3 py-2 rounded-xl bg-cyan-500 text-white text-xs font-extrabold">
            <Megaphone className="w-4 h-4" />
            <span>Promotions</span>
          </span>
        </button>}

        {canUse('theme') && <button
          type="button"
          onClick={onSelectTheme}
          className={`${cardClass} text-left hover:border-cyan-500/60 transition cursor-pointer flex items-center justify-between gap-4`}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase text-cyan-500">Website Theme &amp; Dark Mode</p>
            <p className={`text-base font-black mt-1 ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {activeTheme?.name || DEFAULT_THEME.name}
            </p>
            <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              Built-in and event presets, custom themes &amp; site-wide appearance.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 shrink-0 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold">
            <Palette className="w-4 h-4" />
            <span>Theme</span>
          </span>
        </button>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {canUse('questions') && questionGroups.map((group) => {
          const Icon = ICONS[group.skill] || BookOpen;
          const firstTask = group.tasks[0];
          const count = countForSkill(group.skill);
          return (
            <div key={group.skill} className={`${cardClass} space-y-3`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-xl border ${group.badgeClass}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                      {group.label} ({group.tasks.length} Task Types)
                    </h2>
                    <p aria-busy={summaryLoading} className={`text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                      <LoadingNumber loading={summaryLoading} value={count == null ? null : `${count.toLocaleString()} saved DB questions`}
                        fallback="Question count unavailable" className="w-24 max-w-full" />
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTask(group.skill, firstTask.slug)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-bold cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {group.tasks.map((task) => (
                  <button
                    key={task.slug}
                    type="button"
                    onClick={() => onSelectTask(group.skill, task.slug)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      darkMode
                        ? 'border-zinc-700 text-zinc-300 hover:border-cyan-500 hover:text-cyan-400'
                        : 'border-slate-200 text-slate-700 hover:border-cyan-500 hover:text-cyan-700'
                    }`}
                  >
                    {task.code}: {task.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
