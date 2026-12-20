import { useEffect, useId, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Files,
  Headphones,
  LayoutDashboard,
  Megaphone,
  Menu,
  Mic,
  Newspaper,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { DASHBOARD_PLUGINS } from '../plugins/dashboardPlugins';

const SKILL_ICONS = {
  speaking: Mic,
  writing: PenTool,
  reading: BookOpen,
  listening: Headphones,
};
const SIDEBAR_PREFERENCE = 'ninetypte:superadmin-sidebar-collapsed';
const MAIN_LINKS = [
  { view: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { view: 'profile', label: 'My profile', Icon: UserRound },
  { view: 'users', label: 'Users', Icon: Users },
  { view: 'roles', label: 'Roles', Icon: ShieldCheck },
  { view: 'pages', label: 'Pages', Icon: Files },
  { view: 'blog', label: 'Blog', Icon: Newspaper },
  { view: 'ai-scoring', label: 'AI Scoring (Gemini)', Icon: Cpu },
  { view: 'promotions', label: 'Promotions', Icon: Megaphone },
  { view: 'theme', label: 'Theme', Icon: Palette },
];
const PLUGIN_LINKS = Object.entries(DASHBOARD_PLUGINS).map(([view, { label, Icon }]) => ({ view, label, Icon }));

/**
 * Super Admin sidebar navigation organizing Overview, Gemini AI Scoring,
 * and every PTE Practice task grouped by skill.
 */
export default function SuperAdminSidebar({
  darkMode,
  canUse,
  activeView,
  selectedSkill,
  selectedTaskSlug,
  questionTrack,
  questionGroups,
  summaryCounts,
  summaryLoading,
  drawerOpen = false,
  onOpenDrawer,
  onCloseDrawer,
  onSelectView,
  onSelectTask,
  onSelectQuestionTrack,
}) {
  const navId = useId();
  const drawerId = `${navId}-drawer`;
  const editorActive = activeView === 'puck-editor';
  const closeDrawerButton = useRef(null);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_PREFERENCE) === 'true';
    } catch {
      return false;
    }
  });
  const [expandedSkills, setExpandedSkills] = useState({
    speaking: true,
    writing: true,
    reading: activeView === 'questions' && selectedSkill === 'reading',
    listening: activeView === 'questions' && selectedSkill === 'listening',
  });
  const compactRail = editorActive || collapsed;
  const visiblePlugins = PLUGIN_LINKS.filter(({ view }) => canUse(view));

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_PREFERENCE, String(collapsed));
    } catch {
      // The sidebar can still be toggled when storage is unavailable.
    }
  }, [collapsed]);

  useEffect(() => {
    if (!drawerOpen) return;

    const opener = document.activeElement;
    closeDrawerButton.current?.focus({ preventScroll: true });
    const handleEscape = (event) => {
      if (event.key === 'Escape') onCloseDrawer();
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [drawerOpen, onCloseDrawer]);

  const countMap = {};
  for (const row of summaryCounts?.[questionTrack] || []) {
    countMap[`${row.skill}/${row.taskSlug}`] = Number(row.total || 0);
  }

  const renderSectionLabel = (label, compact) => (
    <div className={compact ? `my-3 border-t ${darkMode ? 'border-zinc-800' : 'border-slate-200'}` : 'px-2 pt-3 pb-1'}>
      <p className={`${compact ? 'sr-only' : 'truncate'} text-[10px] font-extrabold uppercase tracking-wider ${darkMode ? 'text-zinc-500' : 'text-slate-400'}`}>
        {label}
      </p>
    </div>
  );

  const renderLink = ({ view, label, Icon }, compact) => (
    <button
      key={view}
      type="button"
      aria-current={activeView === view ? 'page' : undefined}
      title={compact ? label : undefined}
      onClick={() => {
        onSelectView(view);
        onCloseDrawer?.();
      }}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl py-2.5 text-xs font-bold transition ${
        compact ? 'justify-center px-2' : 'px-3'
      } ${
        activeView === view
          ? 'border border-cyan-500/30 bg-cyan-500/15 text-cyan-500'
          : darkMode
            ? 'text-zinc-300 hover:bg-zinc-800/70'
            : 'text-slate-700 hover:bg-slate-100'
      }`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className={compact ? 'sr-only' : 'truncate'}>{label}</span>
    </button>
  );

  const renderNavigation = (compact, drawer) => (
    <div className={`flex min-h-0 min-w-0 flex-col ${
      drawer || editorActive ? 'h-full' : 'sticky top-0 h-[calc(100dvh-4rem)]'
    }`}>
      <div
        className={`flex min-h-12 shrink-0 items-center gap-2 border-b px-3 ${
          compact ? 'justify-center' : 'justify-between'
        } ${
          darkMode ? 'border-zinc-800' : 'border-slate-200'
        }`}
      >
        <span
          className={`${compact ? 'sr-only' : 'truncate'} text-[11px] font-extrabold uppercase tracking-wider ${
            darkMode ? 'text-zinc-400' : 'text-slate-500'
          }`}
        >
          Admin Navigation
        </span>
        {drawer ? (
          <button
            ref={closeDrawerButton}
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close sidebar"
            className="p-1 rounded hover:bg-slate-200/50 cursor-pointer"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : editorActive ? (
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Open admin sidebar"
            aria-expanded={drawerOpen}
            aria-controls={drawerOpen ? drawerId : undefined}
            title="Open admin sidebar"
            className="grid size-8 cursor-pointer place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <Menu aria-hidden="true" className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((previous) => !previous)}
            aria-expanded={!compact}
            aria-controls={navId}
            aria-label={compact ? 'Expand admin sidebar' : 'Collapse admin sidebar'}
            title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-md transition ${
              darkMode ? 'text-zinc-300 hover:bg-zinc-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {compact
              ? <PanelLeftOpen aria-hidden="true" className="size-4" />
              : <PanelLeftClose aria-hidden="true" className="size-4" />}
          </button>
        )}
      </div>

      <nav id={drawer ? drawerId : navId} aria-label="Admin navigation" className={`min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain ${compact ? 'p-2' : 'p-3'}`}>
        {MAIN_LINKS.filter(({ view }) => canUse(view)).map((link) => renderLink(link, compact))}
        {visiblePlugins.length > 0 && renderSectionLabel('Plugins', compact)}
        {visiblePlugins.map((link) => renderLink(link, compact))}
        {canUse('questions') && renderSectionLabel('Practice Question Bank', compact)}

        {canUse('questions') && !compact && (
          <fieldset className="min-w-0 space-y-1 rounded-xl border border-slate-200 bg-slate-50/80 p-1 dark:border-zinc-800 dark:bg-zinc-900">
            <legend className="sr-only">Question bank track</legend>
            {Object.entries(QUESTION_TRACK_LABELS).map(([track, label]) => (
              <label key={track} className="block cursor-pointer">
                <input
                  type="radio"
                  name={`${drawer ? drawerId : navId}-question-track`}
                  value={track}
                  checked={questionTrack === track}
                  onChange={() => onSelectQuestionTrack(track)}
                  className="peer sr-only"
                />
                <span className="flex min-h-8 items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 text-xs font-bold text-slate-700 transition hover:bg-white peer-checked:border-cyan-200 peer-checked:bg-white peer-checked:text-cyan-800 peer-checked:shadow-xs peer-focus-visible:outline-2 peer-focus-visible:outline-cyan-600 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:peer-checked:border-cyan-500/30 dark:peer-checked:bg-cyan-500/10 dark:peer-checked:text-cyan-300">
                  {label}
                  {questionTrack === track && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
                </span>
              </label>
            ))}
          </fieldset>
        )}

        {canUse('questions') && questionGroups.map((group) => {
          const Icon = SKILL_ICONS[group.skill] || BookOpen;
          const isOpen = !compact && Boolean(expandedSkills[group.skill]);
          const isActiveGroup = compact && activeView === 'questions' && selectedSkill === group.skill;
          return (
            <div key={group.skill} className="space-y-1">
              <button
                type="button"
                aria-expanded={isOpen}
                title={compact ? group.label : undefined}
                onClick={() => {
                  if (compact) {
                    if (editorActive) onOpenDrawer();
                    else setCollapsed(false);
                  }
                  setExpandedSkills((previous) => ({ ...previous, [group.skill]: compact || !previous[group.skill] }));
                }}
                className={`flex w-full cursor-pointer items-center rounded-xl text-xs font-bold transition ${
                  compact ? 'justify-center p-2.5' : 'justify-between px-3 py-2'
                } ${
                  isActiveGroup
                    ? 'bg-cyan-500/15 text-cyan-500'
                    : darkMode
                      ? 'text-zinc-200 hover:bg-zinc-800/60'
                      : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon aria-hidden="true" className="size-3.5 shrink-0 text-cyan-500" />
                  <span className={compact ? 'sr-only' : 'truncate'}>{group.label}</span>
                </span>
                {!compact && (isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                ))}
              </button>

              {isOpen && (
                <div className="pl-4 space-y-0.5">
                  {group.tasks.map((task) => {
                    const isSelected =
                      activeView === 'questions' &&
                      selectedSkill === group.skill &&
                      selectedTaskSlug === task.slug;
                    const count = countMap[`${group.skill}/${task.slug}`] || 0;
                    return (
                      <button
                        key={`${group.skill}-${task.slug}`}
                        type="button"
                        aria-current={isSelected ? 'page' : undefined}
                        onClick={() => {
                          onSelectTask(group.skill, task.slug);
                          onCloseDrawer?.();
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer text-left ${
                          isSelected
                            ? 'bg-cyan-500 text-white shadow-2xs'
                            : darkMode
                              ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{task.title}</span>
                        <span className="min-w-5 shrink-0 text-right">
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                              isSelected
                                ? 'bg-white/25 text-white'
                                : darkMode
                                  ? 'bg-zinc-800 text-cyan-400'
                                  : 'bg-cyan-50 text-cyan-700'
                            }`}
                          >
                            <LoadingNumber loading={summaryLoading} value={summaryCounts ? count : null} />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden shrink-0 overflow-clip border-r transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex lg:flex-col ${
          compactRail ? 'w-16' : 'w-72'
        } ${
          darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        {renderNavigation(compactRail, false)}
      </aside>

      {drawerOpen && (
        <div data-page-scroll-lock={editorActive ? 'always' : 'mobile'} className={`fixed inset-0 z-50 flex ${editorActive ? '' : 'lg:hidden'}`}>
          <div className="fixed inset-0 bg-black/50" onClick={onCloseDrawer} />
          <aside
            className={`relative z-10 w-72 max-w-[85vw] h-full border-r shadow-2xl ${
              darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
            }`}
          >
            {renderNavigation(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
