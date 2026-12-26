import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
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
  Pin,
  Settings,
  ShieldCheck,
  Tags,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { APEX_PANEL_NAME } from '../../backend/shared/apexPanel.js';
import { getPracticeSkillGroupsForTrack, QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { APEX_PANEL_STORAGE } from '../../frontend/src/utils/apexPanelStorage';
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
  { view: 'jobs', label: 'Jobs', Icon: Briefcase },
  { view: 'ai-scoring', label: 'AI Scoring (Gemini)', Icon: Cpu },
  { view: 'promotions', label: 'Promotions', Icon: Megaphone },
  { view: 'payments', label: 'Payments', Icon: CreditCard },
  { view: 'vouchers', label: 'Vouchers', Icon: Ticket },
  { view: 'discounts', label: 'Discounts', Icon: Tags },
  { view: 'support', label: 'Support', Icon: LifeBuoy },
  { view: 'theme', label: 'Theme', Icon: Palette },
  { view: 'mock-tests', label: 'Mock Tests', Icon: ClipboardList },
];
const SETTINGS_LINK = { view: 'settings', label: 'Settings', Icon: Settings };
const PLUGIN_LINKS = Object.entries(DASHBOARD_PLUGINS).map(([view, { label, Icon }]) => ({ view, label, Icon }));
const questionLinkId = (track, skill, slug) => `questions/${track}/${skill}/${slug}`;
const QUESTION_LINKS = Object.keys(QUESTION_TRACK_LABELS).flatMap((track) =>
  getPracticeSkillGroupsForTrack(track).flatMap(({ skill, label, tasks }) => tasks.map(({ slug, title }) => ({
    id: questionLinkId(track, skill, slug), track, skill, slug, label: title,
    context: `${QUESTION_TRACK_LABELS[track]} · ${label}`, Icon: SKILL_ICONS[skill],
  }))),
);

function readSidebarPins(storageKey) {
  if (!storageKey) return [];
  try {
    const pins = JSON.parse(window.localStorage.getItem(storageKey));
    return Array.isArray(pins) ? [...new Set(pins.filter((id) => typeof id === 'string'))] : [];
  } catch {
    return [];
  }
}

/**
 * ApexPanel sidebar navigation organizing Overview, Gemini AI Scoring,
 * and every PTE Practice task grouped by skill.
 */
export default function ApexPanelSidebar({
  accountId,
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
  fileNavigation,
}) {
  const navId = useId();
  const drawerId = `${navId}-drawer`;
  const editorActive = activeView === 'puck-editor';
  const pinStorageKey = accountId == null ? null : `${APEX_PANEL_STORAGE.sidebarPins}:${accountId}`;
  const [pins, setPins] = useState(() => readSidebarPins(pinStorageKey));
  const [pinStatus, setPinStatus] = useState('');
  const pendingPinFocus = useRef(null);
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
  const visibleMainLinks = MAIN_LINKS.filter(({ view }) => canUse(view));
  const visiblePlugins = PLUGIN_LINKS.filter(({ view }) => canUse(view));
  const canUseQuestions = canUse('questions');
  const showSettings = !fileNavigationActive && canUse(SETTINGS_LINK.view);
  const availableLinks = new Map([...visibleMainLinks, ...visiblePlugins, ...(showSettings ? [SETTINGS_LINK] : [])].map((link) => [link.view, link]));
  if (canUseQuestions) {
    for (const link of QUESTION_LINKS) availableLinks.set(link.id, link);
  }
  const pinnedLinks = pins.map((id) => availableLinks.get(id)).filter(Boolean);
  const pinnedIds = new Set(pins);

  useEffect(() => {
    if (!pinStorageKey) return;
    function syncPins(event) {
      if (event.key === pinStorageKey || event.key === null) setPins(readSidebarPins(pinStorageKey));
    }
    window.addEventListener('storage', syncPins);
    return () => window.removeEventListener('storage', syncPins);
  }, [pinStorageKey]);

  useLayoutEffect(() => {
    if (!pendingPinFocus.current) return;
    const { sidebar, id } = pendingPinFocus.current;
    pendingPinFocus.current = null;
    const control = sidebar?.querySelector(`[data-navigation-pin="${CSS.escape(id)}"]`) ??
      sidebar?.querySelector('nav [aria-current="page"]') ?? sidebar?.querySelector('nav button');
    if (!control) return;
    control.focus({ preventScroll: true });
    const nav = control.closest('nav');
    if (nav !== desktopNavigation.current && nav !== drawerNavigation.current) return;
    const row = control.getBoundingClientRect();
    const bounds = nav.getBoundingClientRect();
    if (row.top < bounds.top) nav.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) nav.scrollTop += row.bottom - bounds.bottom;
  }, [pins]);

  function togglePin(event, id, label) {
    const wasPinned = pinnedIds.has(id);
    const next = wasPinned ? pins.filter((pin) => pin !== id) : [id, ...pins];
    if (event.detail === 0) pendingPinFocus.current = { sidebar: event.currentTarget.closest('aside'), id };
    setPins(next);
    setPinStatus(`${wasPinned ? 'Unpinned' : 'Pinned'} ${label}.`);
    if (pinStorageKey) {
      try {
        window.localStorage.setItem(pinStorageKey, JSON.stringify(next));
      } catch {
        // Pins remain usable for the current session if browser storage is unavailable.
      }
    }
  }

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
  for (const track of Object.keys(QUESTION_TRACK_LABELS)) {
    for (const row of summaryCounts?.[track] ?? []) {
      countMap[questionLinkId(track, row.skill, row.taskSlug)] = Number(row.total || 0);
    }
  }

  const renderSectionLabel = (label, compact) => (
    <div className={compact ? `my-3 border-t ${darkMode ? 'border-zinc-800' : 'border-slate-200'}` : 'px-2 pt-3 pb-1'}>
      <p className={`${compact ? 'sr-only' : 'truncate'} text-[10px] font-extrabold uppercase tracking-wider ${darkMode ? 'text-zinc-500' : 'text-slate-400'}`}>
        {label}
      </p>
    </div>
  );

  function renderNavigationRow({ id, label, compact, active, task = false, onOpen, children }) {
    const pinned = pinnedIds.has(id);
    const pinLabel = `${pinned ? 'Unpin' : 'Pin'} ${label}`;
    return <div key={id} className={`relative flex min-w-0 items-center rounded-xl ${active
      ? 'bg-theme-primary/10 text-theme-secondary ring-1 ring-inset ring-theme-primary/25 dark:text-theme-dark-accent'
      : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800/70'}`}>
      <button type="button" aria-current={active ? 'page' : undefined} aria-label={label} title={compact ? label : undefined}
        onClick={() => { onOpen(); onCloseDrawer?.(); }}
        className={`flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary ${task
          ? 'text-[11px] font-semibold lg:min-h-8' : 'text-xs font-bold lg:min-h-9'} ${compact ? 'justify-center px-2' : 'px-3 py-1.5'}`}>
        {children}
      </button>
      {!compact && <button type="button" data-navigation-pin={id} aria-label={pinLabel} title={pinLabel}
        onClick={(event) => togglePin(event, id, label)}
        className={`mr-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-theme-primary/10 hover:text-theme-secondary focus-visible:outline-2 focus-visible:outline-theme-primary lg:size-8 dark:hover:text-theme-dark-accent ${pinned
          ? 'text-theme-secondary dark:text-theme-dark-accent' : 'text-slate-500 dark:text-zinc-400'}`}>
        <Pin aria-hidden="true" className={`size-3.5 ${pinned ? 'fill-current' : ''}`} />
      </button>}
      {compact && pinned && <Pin aria-hidden="true" className="pointer-events-none absolute right-1.5 top-1.5 size-2.5 fill-current text-theme-secondary dark:text-theme-dark-accent" />}
    </div>;
  }

  function renderLink({ view, label, Icon }, compact) {
    return renderNavigationRow({
      id: view, label, compact, active: activeView === view, onOpen: () => onSelectView(view),
      children: <>
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className={compact ? 'sr-only' : 'truncate'}>{label}</span>
      </>,
    });
  }

  function renderQuestionLink({ id, skill, slug, label, track, context, Icon }, compact, pinned = false) {
    const active = activeView === 'questions' && questionTrack === track && selectedSkill === skill && selectedTaskSlug === slug;
    return renderNavigationRow({
      id, label: `${label} (${context})`, compact, active, task: !pinned,
      onOpen: () => onSelectTask(skill, slug, track),
      children: <>
        {pinned && <Icon aria-hidden="true" className="size-4 shrink-0" />}
        {!compact && <>
          <span className="min-w-0 flex-1 truncate">
            {label}
            {pinned && <span className="block truncate text-[10px] font-medium text-slate-500 dark:text-zinc-400">{context}</span>}
          </span>
          <span className="min-w-[5ch] shrink-0 text-right">
            {summaryLoading ? <LoadingNumber loading /> : summaryCounts && <span
              className="rounded-full bg-theme-primary/10 px-1.5 text-[10px] font-bold text-theme-secondary dark:text-theme-dark-accent">
              {countMap[id] ?? 0}
            </span>}
          </span>
        </>}
      </>,
    });
  }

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
        {pinnedLinks.length > 0 && <>
          <div className="space-y-1.5" role="group" aria-label="Pinned navigation">
            {renderSectionLabel('Pinned', compact)}
            {pinnedLinks.map((link) => link.track ? renderQuestionLink(link, compact, true) : renderLink(link, compact))}
          </div>
          <div className="my-2 border-t border-theme-primary/15" />
        </>}
        {visibleMainLinks.filter(({ view }) => !pinnedIds.has(view)).map((link) => renderLink(link, compact))}
        {visiblePlugins.some(({ view }) => !pinnedIds.has(view)) && renderSectionLabel('Plugins', compact)}
        {visiblePlugins.filter(({ view }) => !pinnedIds.has(view)).map((link) => renderLink(link, compact))}
        {canUseQuestions && renderSectionLabel('Practice Question Bank', compact)}

        {canUseQuestions && !compact && (
          <QuestionTrackSelect value={questionTrack} onChange={onSelectQuestionTrack} />
        )}

        {canUseQuestions && questionGroups.map((group) => {
          const tasks = group.tasks.filter(({ slug }) => !pinnedIds.has(questionLinkId(questionTrack, group.skill, slug)));
          if (!tasks.length) return null;
          const Icon = SKILL_ICONS[group.skill] || BookOpen;
          const isOpen = !compact && Boolean(expandedSkills[group.skill]);
          const isActiveGroup = compact && activeView === 'questions' && selectedSkill === group.skill &&
            !pinnedIds.has(questionLinkId(questionTrack, group.skill, selectedTaskSlug));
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
                  {tasks.map(({ slug, title }) => renderQuestionLink({
                    id: questionLinkId(questionTrack, group.skill, slug), track: questionTrack, skill: group.skill, slug, label: title,
                    context: `${QUESTION_TRACK_LABELS[questionTrack]} · ${group.label}`,
                  }, compact))}
                </div>
              )}
            </div>
          );
        })}
        </>}
      </nav>
      {showSettings && !pinnedIds.has(SETTINGS_LINK.view) && (
        <nav aria-label={`${APEX_PANEL_NAME} settings`} className={`shrink-0 border-t p-2 ${darkMode ? 'border-zinc-800' : 'border-slate-200'}`}>
          {renderLink(SETTINGS_LINK, compact)}
        </nav>
      )}
    </div>
  );

  return (
    <>
      <p role="status" className="sr-only">{pinStatus}</p>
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
