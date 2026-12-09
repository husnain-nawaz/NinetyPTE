import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, Globe, LogOut, Megaphone, Menu, Moon, Palette, ShieldCheck, Sun } from 'lucide-react';
import { normalizeAuditLogEntry, useNotify } from '../frontend/src/notifications';
import { PageContentSkeleton, Shimmer } from '../frontend/src/components/common/LoadingSkeleton';
import { usePortal } from '../PTEDashboard/shared/portalContext';
import { clearUserSession, getStoredUser } from '../frontend/src/utils/auth';
import LogoutConfirmModal from '../PTEDashboard/shared/profile/LogoutConfirmModal';
import AiScoringPanel from './components/AiScoringPanel';
import QuestionBankManager from './components/QuestionBankManager';
import SuperAdminNotificationsSidebar from './components/SuperAdminNotificationsSidebar';
import SuperAdminSidebar from './components/SuperAdminSidebar';
import SuperOverviewPanel from './components/SuperOverviewPanel';
import BlogPanel from './components/pages/BlogPanel';
import PagesPanel from './components/pages/PagesPanel';
import PromotionsManagerPanel from './components/promotions/PromotionsManagerPanel';
import ThemeManagerPanel from './components/theme/ThemeManagerPanel';
import UsersDirectoryPanel from './components/UsersDirectoryPanel';
import { PRACTICE_SKILL_GROUPS } from './data/practiceTasksMeta';
import { DASHBOARD_PLUGINS } from './plugins/dashboardPlugins';
import { fetchAdminAuditLogs, fetchAiScoringStatus, fetchQuestionSummary } from './services/superAdminApi';

const EMPTY_SUMMARY = { academic: [], core: [], combined: [] };
const NOTIF_READ_AT_KEY = 'ninetypte_superadmin_notif_read_at';
const NOTIF_HIDDEN_KEY = 'ninetypte_superadmin_notif_hidden_v1';

function readNotifReadAt() {
  try {
    return Number(localStorage.getItem(NOTIF_READ_AT_KEY) || '0');
  } catch {
    return 0;
  }
}

function readHiddenNotifIds() {
  try {
    const raw = localStorage.getItem(NOTIF_HIDDEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * SuperDashboard — Super Admin workspace with sidebar navigation for managing
 * PTE Academic & Core practice questions (text/audio/images/answers) and AI scoring.
 */
export default function SuperDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { portalDarkMode: darkMode, setPortalDarkMode } = usePortal();
  const user = getStoredUser() || {};

  const selectedSkill = searchParams.get('skill');
  const selectedTaskSlug = searchParams.get('task');
  const routeView = searchParams.get('view');
  const requestedView = routeView === 'library' ? 'file-manager' : routeView;
  const plugin = Object.hasOwn(DASHBOARD_PLUGINS, requestedView) ? DASHBOARD_PLUGINS[requestedView] : null;
  const PluginPanel = plugin?.Panel;
  const advancedFiles = searchParams.get('mode') === 'advanced';
  const validTask = PRACTICE_SKILL_GROUPS.some((group) => group.skill === selectedSkill &&
    group.tasks.some((task) => task.slug === selectedTaskSlug));
  const activeView = requestedView === 'users' || requestedView === 'ai-scoring' ||
    requestedView === 'promotions' || requestedView === 'theme' || requestedView === 'pages' || requestedView === 'blog' || plugin ||
    (requestedView === 'questions' && validTask) ? requestedView : 'overview';
  const editorActive = plugin?.fullscreen === true;
  const { adminEvents } = useNotify();
  const [navigationDrawerOpen, setNavigationDrawerOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState(null);
  const [lastReadAt, setLastReadAt] = useState(readNotifReadAt);
  const [hiddenNotifIds, setHiddenNotifIds] = useState(readHiddenNotifIds);
  const [questionSummary, setQuestionSummary] = useState({ pending: true });
  const [aiStatus, setAiStatus] = useState(null);
  const metadataRequest = useRef(null);
  const summaryCounts = questionSummary.data;
  const summaryLoading = questionSummary.pending && !summaryCounts;

  const refreshMetadata = useCallback(async () => {
    metadataRequest.current?.abort();
    const request = new AbortController();
    metadataRequest.current = request;
    const { signal } = request;

    await Promise.all([
      fetchQuestionSummary({ signal }).then((data) => {
        if (!signal.aborted) setQuestionSummary({ data: data || EMPTY_SUMMARY });
      }, () => {
        if (!signal.aborted) setQuestionSummary((previous) => ({ data: previous.data, error: true }));
      }),
      fetchAiScoringStatus().then((status) => {
        if (!signal.aborted && status) setAiStatus(status);
      }).catch(() => {}),
      fetchAdminAuditLogs({ signal }).then((audit) => {
        if (!signal.aborted) setAuditLogs(Array.isArray(audit) ? audit.map(normalizeAuditLogEntry).filter(Boolean) : []);
      }).catch(() => {
        if (!signal.aborted) setAuditLogs((previous) => previous ?? []);
      }),
    ]);
  }, []);

  useEffect(() => {
    refreshMetadata();
    return () => metadataRequest.current?.abort();
  }, [refreshMetadata]);

  useEffect(() => {
    if (routeView === 'library') setSearchParams({ view: 'file-manager' }, { replace: true });
  }, [routeView, setSearchParams]);

  const hiddenSet = useMemo(() => new Set(hiddenNotifIds), [hiddenNotifIds]);
  const combinedNotifications = useMemo(() => {
    const merged = [...(adminEvents || []), ...(auditLogs || [])]
      .filter((item) => item && !hiddenSet.has(item.id));
    return merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [adminEvents, auditLogs, hiddenSet]);

  const unreadNotificationsCount = useMemo(
    () => combinedNotifications.filter((item) => new Date(item.createdAt).getTime() > lastReadAt).length,
    [combinedNotifications, lastReadAt]
  );

  const markNotificationsRead = () => {
    const now = Date.now();
    setLastReadAt(now);
    try {
      localStorage.setItem(NOTIF_READ_AT_KEY, String(now));
    } catch {
      // Ignore storage errors
    }
  };

  const handleOpenNotifications = () => {
    setNotificationsOpen(true);
    fetchAdminAuditLogs()
      .then((audit) => {
        if (Array.isArray(audit)) setAuditLogs(audit.map(normalizeAuditLogEntry).filter(Boolean));
      })
      .catch(() => {});
  };

  const hideNotificationIds = (ids) => {
    setHiddenNotifIds((prev) => {
      const next = [...new Set([...prev, ...ids])].slice(-300);
      try {
        localStorage.setItem(NOTIF_HIDDEN_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const setActiveView = (view) => setSearchParams(view === 'overview' ? {} : { view });
  const handleSelectTask = (skill, task) => setSearchParams({ view: 'questions', skill, task });

  const handleLogout = () => {
    clearUserSession();
    navigate('/login');
  };

  const openNavigationDrawer = useCallback(() => setNavigationDrawerOpen(true), []);
  const closeNavigationDrawer = useCallback(() => setNavigationDrawerOpen(false), []);
  const retryMetadata = () => {
    setQuestionSummary((previous) => ({ data: previous.data, pending: true }));
    refreshMetadata();
  };

  const pluginProps = {
    'puck-editor': { onOpenNavigation: openNavigationDrawer, navigationOpen: navigationDrawerOpen },
    'file-manager': { darkMode, advanced: advancedFiles },
    charts: {
      darkMode, summary: questionSummary.data, pending: questionSummary.pending, error: questionSummary.error, onRetry: retryMetadata,
    },
  };

  return (
    <div
      className={`flex flex-col transition-colors ${editorActive ? 'fixed inset-0 overflow-hidden' : 'min-h-screen'} ${
        darkMode ? 'bg-[#090b0f] text-zinc-100' : 'bg-slate-50 text-slate-800'
      }`}
    >
      {/* Super Admin Topbar */}
      <header
        className={`${editorActive ? 'hidden' : 'flex'} h-16 border-b px-4 sm:px-6 items-center justify-between shadow-xs transition-colors ${
          darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openNavigationDrawer}
            aria-label="Open admin sidebar"
            className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-zinc-700 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <Link to="/" className="inline-flex items-center hover:opacity-85 transition">
            <span className={`text-xl font-black tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              ninety<span className="text-cyan-500 font-extrabold">pte</span>
            </span>
          </Link>
          <span className="inline-flex items-center gap-1 text-[11px] bg-slate-900 text-white px-2.5 py-0.5 rounded font-bold uppercase tracking-wider ml-1 border border-zinc-700/70">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            Super Admin
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveView('promotions')}
            aria-label="Promotional Modals"
            aria-pressed={activeView === 'promotions'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              activeView === 'promotions'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                : darkMode
                  ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                  : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Promotions</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('theme')}
            aria-label="Website Theme"
            aria-pressed={activeView === 'theme'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              activeView === 'theme'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                : darkMode
                  ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                  : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Theme</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNotifications}
            aria-label="Open notifications"
            className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              notificationsOpen
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                : darkMode
                  ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                  : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Notifications</span>
            {auditLogs === null ? <Shimmer variant="number" className="w-4 text-[10px]" /> : unreadNotificationsCount > 0 && (
              <span className="inline-flex min-w-4 h-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setPortalDarkMode((prev) => !prev)}
            aria-label="Toggle dark mode"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
          </button>

          <Link
            to="/dashboard"
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-zinc-200 hover:text-cyan-300 hover:border-cyan-400'
                : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Student Portal</span>
          </Link>

          <div className={`hidden md:flex items-center gap-2 text-xs ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>
            <div className="w-7 h-7 rounded-full bg-slate-900 text-cyan-300 flex items-center justify-center font-bold border border-zinc-700">
              H
            </div>
            <span className={`font-semibold ${darkMode ? 'text-white' : 'text-slate-800'}`}>{user.email}</span>
          </div>

          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-zinc-200 hover:text-rose-400 hover:border-rose-500/60'
                : 'border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50'
            }`}
            title="Log out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <SuperAdminSidebar
          darkMode={darkMode}
          activeView={activeView}
          selectedSkill={selectedSkill}
          selectedTaskSlug={selectedTaskSlug}
          summaryCounts={summaryCounts}
          summaryLoading={summaryLoading}
          drawerOpen={navigationDrawerOpen}
          onOpenDrawer={openNavigationDrawer}
          onCloseDrawer={closeNavigationDrawer}
          onSelectView={setActiveView}
          onSelectTask={handleSelectTask}
        />

        <main className={`min-w-0 flex-1 ${editorActive ? 'flex min-h-0 flex-col overflow-hidden' : 'overflow-y-auto p-5 sm:p-8'}`}>
          <div className={editorActive ? 'flex min-h-0 flex-1 flex-col' : `mx-auto ${plugin?.wide ? 'max-w-[1440px]' : 'max-w-5xl'}`}>
            {activeView === 'overview' && (
              <SuperOverviewPanel
                darkMode={darkMode}
                summaryCounts={summaryCounts}
                summaryLoading={summaryLoading}
                aiStatus={aiStatus}
                onSelectTask={handleSelectTask}
                onSelectAiScoring={() => setActiveView('ai-scoring')}
                onSelectView={setActiveView}
                onSelectPromotions={() => setActiveView('promotions')}
                onSelectTheme={() => setActiveView('theme')}
              />
            )}

            {activeView === 'users' && <UsersDirectoryPanel darkMode={darkMode} />}

            {activeView === 'ai-scoring' && <AiScoringPanel darkMode={darkMode} />}

            {activeView === 'pages' && <PagesPanel />}

            {activeView === 'blog' && <BlogPanel />}

            {activeView === 'promotions' && <PromotionsManagerPanel darkMode={darkMode} />}

            {activeView === 'theme' && <ThemeManagerPanel darkMode={darkMode} />}

            {PluginPanel && (
              <Suspense fallback={editorActive || activeView === 'file-manager' ? (
                <p role="status" className="p-5 text-sm">Loading {plugin.label}…</p>
              ) : <PageContentSkeleton label={`Loading ${plugin.label}`} />}>
                <PluginPanel key={activeView === 'file-manager' && advancedFiles ? 'advanced-files' : activeView} {...pluginProps[activeView]} />
              </Suspense>
            )}

            {activeView === 'questions' && (
              <QuestionBankManager
                key={`${selectedSkill}-${selectedTaskSlug}`}
                darkMode={darkMode}
                skill={selectedSkill}
                taskSlug={selectedTaskSlug}
                onDataChanged={refreshMetadata}
              />
            )}
          </div>
        </main>
      </div>

      <SuperAdminNotificationsSidebar
        isOpen={notificationsOpen}
        darkMode={darkMode}
        notifications={combinedNotifications}
        lastReadAt={lastReadAt}
        onClose={() => setNotificationsOpen(false)}
        onMarkAllRead={markNotificationsRead}
        onDeleteNotification={(id) => hideNotificationIds([id])}
        onClearAllNotifications={() =>
          hideNotificationIds(combinedNotifications.map((item) => item.id))
        }
      />

      <LogoutConfirmModal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={handleLogout}
      />
    </div>
  );
}
