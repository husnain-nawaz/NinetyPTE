import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import {
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Cpu,
  CreditCard,
  Files,
  Headphones,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Menu,
  Mic,
  Newspaper,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Settings,
  ShieldCheck,
  Tags,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { APEX_PANEL_NAME } from '../../backend/shared/apexPanel.js';
import { DASHBOARD_PLUGINS } from '../plugins/dashboardPlugins';
import FileManagerNavigation from '../plugins/file-manager/FileManagerNavigation';
import QuestionTrackSelect from './QuestionTrackSelect';

const SKILL_ICONS = {
  speaking: Mic,
  writing: PenTool,
  reading: BookOpen,
  listening: Headphones,
};
const MAIN_LINKS = [
  { view: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { view: 'users', label: 'Users', Icon: Users },
  { view: 'roles', label: 'Roles', Icon: ShieldCheck },
  { view: 'pages', label: 'Pages', Icon: Files },
  { view: 'blog', label: 'Blog', Icon: Newspaper },
  { view: 'jobs', label: 'Jobs', Icon: Briefcase, to: '/pte-jobs' },
  { view: 'ai-scoring', label: 'AI Scoring (Gemini)', Icon: Cpu },
  { view: 'promotions', label: 'Promotions', Icon: Megaphone },
  { view: 'payments', label: 'Payments', Icon: CreditCard },
  { view: 'vouchers', label: 'Vouchers', Icon: Ticket },
  { view: 'discounts', label: 'Discounts', Icon: Tags },
  { view: 'support', label: 'Support', Icon: LifeBuoy },
  { view: 'theme', label: 'Theme', Icon: Palette },
];
const MOCK_TESTS_LINK = { view: 'mock-tests', label: 'Student Mock Tests', Icon: ClipboardList };
const SETTINGS_LINK = { view: 'settings', label: 'Settings', Icon: Settings };
const PLUGIN_LINKS = Object.entries(DASHBOARD_PLUGINS).map(([view, { label, Icon }]) => ({ view, label, Icon }));

/**
 * ApexPanel sidebar navigation organizing Overview, Gemini AI Scoring,
 * and every PTE Practice task grouped by skill.
 */
export default function ApexPanelSidebar({
  darkMode,
  canUse,
  activeView,
  selectedSkill,
  selectedTaskSlug,
  questionTrack,
  questionGroups,
  summaryCounts,
  summaryLoading,
  collapsed,
  setCollapsed,
  drawerOpen = false,
  mobileTriggerRef,
  onOpenDrawer,
  onCloseDrawer,
  onSelectView,
  onSelectTask,
  onSelectQuestionTrack,
  mockTestsPath,
  fileNavigation,
}) {
  const navId = useId();
  const drawerId = `${navId}-drawer`;
  const editorActive = activeView === 'puck-editor';
  const closeDrawerButton = useRef(null);
  const desktopNavigation = useRef(null);
  const drawerNavigation = useRef(null);
  const fileNavigationActive = Boolean(fileNavigation);
  const previousFileNavigation = useRef(fileNavigationActive);
  const [expandedSkills, setExpandedSkills] = useState({
    speaking: true,
    writing: true,
    reading: activeView === 'questions' && selectedSkill === 'reading',
    listening: activeView === 'questions' && selectedSkill === 'listening',
  });
  const compactRail = editorActive || (collapsed && !fileNavigationActive);
  const visiblePlugins = PLUGIN_LINKS.filter(({ view }) => canUse(view));

  useLayoutEffect(() => {
    if (previousFileNavigation.current === fileNavigationActive) return;
    previousFileNavigation.current = fileNavigationActive;
    const nav = drawerOpen ? drawerNavigation.current : desktopNavigation.current;
    nav?.querySelector(fileNavigationActive ? '[data-file-manager-back]' : '[aria-current="page"]')?.focus({ preventScroll: true });
  }, [fileNavigationActive, drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;

    const drawer = closeDrawerButton.current?.closest('aside');
    const focused = document.activeElement;
    const focusInDrawer = drawer?.contains(focused);
    const opener = focusInDrawer || focused === document.body ? null : focused;
    if (!focusInDrawer) closeDrawerButton.current?.focus({ preventScroll: true });
    const handleEscape = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (CSS.supports('selector(select:open)') && drawer?.querySelector('select:open')) return;
      onCloseDrawer();
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      const restoreFocus = opener instanceof HTMLElement && opener.isConnected ? opener : mobileTriggerRef.current;
      restoreFocus?.focus({ preventScroll: true });
    };
  }, [drawerOpen, mobileTriggerRef, onCloseDrawer]);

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

  const renderLink = ({ view, label, Icon, to }, compact) => {
    const Control = to ? Link : 'button';
    return (
      <Control
        key={view}
        {...(to ? { to } : { type: 'button' })}
        aria-current={activeView === view ? 'page' : undefined}
        title={compact ? label : undefined}
        onClick={() => {
          if (!to) onSelectView(view);
          onCloseDrawer?.();
        }}
        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl py-2.5 text-xs font-bold transition ${
          to ? 'min-h-11' : ''
        } ${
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
      </Control>
    );
  };

  const renderNavigation = (compact, drawer) => (
    <div className={`flex min-h-0 min-w-0 flex-col ${
      drawer || editorActive ? 'h-full' : 'sticky top-16 h-[calc(100dvh-4rem)]'
    }`}>
      <div
        className={`flex min-h-12 shrink-0 items-center gap-2 border-b px-3 ${
          compact ? 'justify-center' : 'justify-between'
        } ${
          darkMode ? 'border-zinc-800' : 'border-slate-200'
        }`}
      >
        <span
          className={`${compact ? 'sr-only' : 'truncate'} ${fileNavigationActive ? 'uppercase' : ''} text-[11px] font-extrabold tracking-wider ${
            darkMode ? 'text-zinc-400' : 'text-slate-500'
          }`}
        >
          {fileNavigationActive ? 'Advanced File Manager' : `${APEX_PANEL_NAME} Navigation`}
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
            aria-label={`Open ${APEX_PANEL_NAME} sidebar`}
            aria-expanded={drawerOpen}
            aria-controls={drawerOpen ? drawerId : undefined}
            title={`Open ${APEX_PANEL_NAME} sidebar`}
            className="grid size-8 cursor-pointer place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <Menu aria-hidden="true" className="size-4" />
          </button>
        ) : !fileNavigationActive && (
          <button
            type="button"
            onClick={() => setCollapsed((previous) => !previous)}
            aria-expanded={!compact}
            aria-controls={navId}
            aria-label={`${compact ? 'Expand' : 'Collapse'} ${APEX_PANEL_NAME} sidebar`}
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

      <nav
        key={fileNavigationActive ? 'file-navigation' : 'admin-navigation'}
        ref={drawer ? drawerNavigation : desktopNavigation}
        id={drawer ? drawerId : navId}
        aria-label={fileNavigationActive ? 'File manager navigation' : `${APEX_PANEL_NAME} navigation`}
        className={`apexpanel-navigation-enter relative min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] ${compact ? 'p-2' : 'p-3'}`}
      >
        {fileNavigationActive ? <FileManagerNavigation {...fileNavigation} onNavigate={drawer ? onCloseDrawer : undefined} /> : <>
        {MAIN_LINKS.filter(({ view, to }) => to || canUse(view)).map((link) => renderLink(link, compact))}
        {mockTestsPath && renderLink({ ...MOCK_TESTS_LINK, to: mockTestsPath }, compact)}
        {visiblePlugins.length > 0 && renderSectionLabel('Plugins', compact)}
        {visiblePlugins.map((link) => renderLink(link, compact))}
        {canUse('questions') && renderSectionLabel('Practice Question Bank', compact)}

        {canUse('questions') && !compact && (
          <QuestionTrackSelect value={questionTrack} onChange={onSelectQuestionTrack} />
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
                        <span className="min-w-[5ch] shrink-0 text-right">
                          {summaryLoading ? <LoadingNumber loading /> : summaryCounts && <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                              isSelected
                                ? 'bg-white/25 text-white'
                                : darkMode
                                  ? 'bg-zinc-800 text-cyan-400'
                                  : 'bg-cyan-50 text-cyan-700'
                            }`}
                          >
                            {count}
                          </span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        </>}
      </nav>
      {!fileNavigationActive && (
        <nav aria-label={`${APEX_PANEL_NAME} settings`} className={`shrink-0 border-t p-2 [&>button]:min-h-11 ${darkMode ? 'border-zinc-800' : 'border-slate-200'}`}>
          {renderLink(SETTINGS_LINK, compact || drawer)}
        </nav>
      )}
    </div>
  );

  return (
    <>
      <aside
        data-event-admin-sidebar
        className={`hidden shrink-0 overflow-clip border-r transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex lg:flex-col ${
          compactRail ? 'w-16' : 'w-72'
        } ${
          darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        {renderNavigation(compactRail, false)}
      </aside>

      {drawerOpen && (
        <div data-page-scroll-lock={editorActive ? 'always' : 'mobile'} className={`fixed inset-x-0 top-0 z-50 flex h-dvh ${editorActive ? '' : 'lg:hidden'}`}>
          <div className="apexpanel-drawer-backdrop-enter absolute inset-0 bg-black/50" onClick={onCloseDrawer} />
          <aside
            data-event-admin-sidebar
            className={`apexpanel-mobile-navigation-enter relative z-10 w-72 max-w-[85vw] h-full border-r shadow-2xl ${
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
