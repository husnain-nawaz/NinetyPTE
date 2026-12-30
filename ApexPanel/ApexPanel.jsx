import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CyanBarsLoader } from '../PTEDashboard/shared/CyanBarsLoader';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, Globe, LogOut, Megaphone, Menu, Moon, Palette, ShieldCheck, Sun } from 'lucide-react';
import { getRequiredQuestionTrack } from '../backend/modules/question-bank/questionTracks.js';
import { isUserPracticeFolder } from '../backend/modules/media/practiceRecordingPaths.js';
import { APEX_PANEL_NAME } from '../backend/shared/apexPanel.js';
import { getBlogPagePath, getPublicCmsPagePath } from '../backend/shared/cmsPages.js';
import { canEditDashboardPage, DASHBOARD_PERMISSIONS, hasDashboardPermission, hasMockCatalogPermission, hasVoucherPermission } from '../backend/shared/dashboardPermissions.js';
import { isPortalRestricted } from '../backend/shared/accountAccess.js';
import { useStoredAuthUser } from '../frontend/src/hooks/useStoredAuthUser';
import { normalizeAuditLogEntry, useNotify } from '../frontend/src/notifications';
import { APEX_PANEL_STORAGE } from '../frontend/src/utils/apexPanelStorage';
import { usePortal } from '../PTEDashboard/shared/portalContext';
import { clearUserSession, isSuperAdmin } from '../frontend/src/utils/auth';
import LogoutConfirmModal from '../PTEDashboard/shared/profile/LogoutConfirmModal';
import AiScoringPanel from './components/AiScoringPanel';
import DashboardProfileCard from './components/DashboardProfileCard';
import DashboardToolbarAction from './components/DashboardToolbarAction';
import JobsPanel from './components/jobs/JobsPanel';
import MockTestsPanel from './components/MockTestsPanel';
import QuestionBankManager from './components/QuestionBankManager';
import RolesPanel from './components/RolesPanel';
import SettingsPanel from './components/SettingsPanel';
import SupportPanel from './components/SupportPanel';
import LearningRecoveryPanel from './components/LearningRecoveryPanel';
import ApexPanelNotificationsSidebar from './components/ApexPanelNotificationsSidebar';
import ApexPanelProfile from './components/ApexPanelProfile';
import { ApexPanelPagePins } from './components/ApexPanelPagePin';
import ApexPanelSidebar, { getActiveNavigationPin } from './components/ApexPanelSidebar';
import ApexPanelOverview from './components/ApexPanelOverview';
import BlogPanel from './components/pages/BlogPanel';
import PagesPanel from './components/pages/PagesPanel';
import PaymentsPanel from './components/payments/PaymentsPanel';
import PromotionsManagerPanel from './components/promotions/PromotionsManagerPanel';
import DashboardContentPanel from './components/DashboardContentPanel';
import ReferralsPanel from './components/ReferralsPanel';
import SidebarBannersPanel from './components/SidebarBannersPanel';
import ThemeManagerPanel from './components/theme/ThemeManagerPanel';
import UsersDirectoryPanel from './components/UsersDirectoryPanel';
import VouchersPanel from './components/vouchers/VouchersPanel';
import { getPracticeSkillGroupsForTrack } from '../backend/shared/practiceTasksMeta.js';
import { DASHBOARD_PLUGINS } from './plugins/dashboardPlugins';
import { getFileCollection } from './plugins/file-manager/fileManagerCollections';
import useFileManagerStorage from './plugins/file-manager/useFileManagerStorage';
import { JOB_RESUME_FOLDER } from '../backend/shared/jobListings.js';
import { fetchAdminAuditLogs, fetchAiScoringStatus, fetchQuestionSummary } from './services/apexPanelApi';
import './apexPanelMotion.css';
import './apexPanelSelects.css';
import './apexPanelActions.css';

const EMPTY_SUMMARY = { academic: [], core: [], combined: [] };
const DiscountsPanel = lazy(() => import('./components/discounts/DiscountsPanel'));
const ContactInboxPanel = lazy(() => import('./components/contact-inbox/ContactInboxPanel'));
const SUPER_ADMIN_VIEWS = new Set(['roles', 'profile', 'theme']);
const DASHBOARD_VIEWS = new Map([
  ['settings', null],
  ['jobs', null],
  ...DASHBOARD_PERMISSIONS.flatMap(({ view, id }) => view ? [[view, id]] : []),
]);
const LEGACY_VIEWS = new Map([['library', 'file-manager']]);
const RETIRED_VIEWS = new Set(['analytics', 'charts']);

function readSidebarCollapsed() {
  try {
    return localStorage.getItem(APEX_PANEL_STORAGE.sidebarCollapsed) === 'true';
  } catch {
    return false;
  }
}

function readNotifReadAt() {
  try {
    return Number(localStorage.getItem(APEX_PANEL_STORAGE.notificationsReadAt) || '0');
  } catch {
    return 0;
  }
}

function readHiddenNotifIds() {
  try {
    const raw = localStorage.getItem(APEX_PANEL_STORAGE.hiddenNotifications);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Staff workspace for managing PTE Academic and Core resources, AI scoring, and support.
 */
export default function ApexPanel() {
  const navigate = useNavigate();
  const { key: locationKey } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { portalDarkMode: darkMode, setPortalDarkMode } = usePortal();
  const user = useStoredAuthUser();
  const superAdmin = isSuperAdmin(user);
  const canAccessStudentPortal = !isPortalRestricted(user, 'student');
  const canSeePearsonVouchers = hasVoucherPermission(user, 'pearson');
  const canSeeMockVouchers = hasVoucherPermission(user, 'mock');
  const canUse = useCallback((permission) => {
    if (permission === 'mock-tests') return hasMockCatalogPermission(user, 'view');
    if (permission === 'vouchers') return canSeePearsonVouchers || canSeeMockVouchers;
    if (DASHBOARD_VIEWS.get(permission) === null) return true;
    if (SUPER_ADMIN_VIEWS.has(permission)) return superAdmin;
    return hasDashboardPermission(user, DASHBOARD_VIEWS.get(permission) ?? permission);
  }, [user, superAdmin, canSeePearsonVouchers, canSeeMockVouchers]);
  const canSeeNotifications = canUse('notifications');
  const canSeeSummary = ['overview', 'questions'].some(canUse);
  const canSeeAiScoring = canUse('ai-scoring');

  const requestedSkill = searchParams.get('skill');
  const requestedTask = searchParams.get('task');
  const requestedTrack = searchParams.get('track');
  const routeView = searchParams.get('view');
  const retiredView = RETIRED_VIEWS.has(routeView);
  const legacyView = LEGACY_VIEWS.get(routeView);
  const requestedView = legacyView ?? (routeView || 'overview');
  const requestedPage = getPublicCmsPagePath(searchParams.get('page'));
  const canOpenPageArchive = requestedView === 'pages' && searchParams.get('recycle') === '1' && canUse('puck-editor');
  const canOpenRequestedView = requestedView === 'puck-editor' && !superAdmin
    ? (requestedPage ? canEditDashboardPage(user, Boolean(getBlogPagePath(requestedPage))) : canUse('puck-editor'))
    : canOpenPageArchive || (DASHBOARD_VIEWS.has(requestedView) || SUPER_ADMIN_VIEWS.has(requestedView)) && canUse(requestedView);
  const fallbackView = DASHBOARD_PERMISSIONS.find(({ view }) => view && canUse(view))?.view;
  const activeView = canOpenRequestedView ? requestedView : fallbackView;
  const redirectView = retiredView ? fallbackView : (canOpenRequestedView ? legacyView : null);
  const questionBankActive = activeView === 'questions';
  const requiredTrack = questionBankActive ? getRequiredQuestionTrack(requestedSkill, requestedTask) : null;
  const questionTrack = requiredTrack ?? (requestedTrack === 'core' ? 'core' : 'academic');
  const questionGroups = useMemo(() => getPracticeSkillGroupsForTrack(questionTrack), [questionTrack]);
  const selectedGroup = questionGroups.find(({ skill }) => skill === requestedSkill) ?? questionGroups[0];
  const selectedSkill = selectedGroup.skill;
  const selectedTaskSlug = selectedGroup.tasks.find(({ slug }) => slug === requestedTask)?.slug ?? selectedGroup.tasks[0].slug;
  const plugin = Object.hasOwn(DASHBOARD_PLUGINS, activeView) ? DASHBOARD_PLUGINS[activeView] : null;
  const PluginPanel = plugin?.Panel;
  const advancedFiles = activeView === 'file-manager' && canOpenRequestedView && searchParams.get('mode') === 'advanced';
  const requestedFileFolder = advancedFiles ? searchParams.get('folder') || '/' : '/';
  const privateFileFolder = requestedFileFolder === JOB_RESUME_FOLDER || isUserPracticeFolder(requestedFileFolder);
  const fileFolderId = privateFileFolder && !superAdmin ? '/' : requestedFileFolder;
  const fileCollection = getFileCollection(searchParams.get('media')).id;
  const fileStorage = useFileManagerStorage(advancedFiles, superAdmin);
  const activeFileFolder = fileStorage.tree?.get(fileFolderId) ?? fileStorage.tree?.get('/');
  const editorActive = plugin?.fullscreen === true;
  const { adminEvents } = useNotify();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const [navigationDrawerOpen, setNavigationDrawerOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState(null);
  const [lastReadAt, setLastReadAt] = useState(readNotifReadAt);
  const [hiddenNotifIds, setHiddenNotifIds] = useState(readHiddenNotifIds);
  const [questionSummary, setQuestionSummary] = useState({ pending: true });
  const [aiStatus, setAiStatus] = useState();
  const metadataRequest = useRef(null);
  const mobileNavigationTrigger = useRef(null);
  const summaryCounts = questionSummary.data;
  const summaryLoading = questionSummary.pending && !summaryCounts;

  useEffect(() => {
    try {
      localStorage.setItem(APEX_PANEL_STORAGE.sidebarCollapsed, String(sidebarCollapsed));
    } catch {
      // The sidebar still responds when storage is unavailable.
    }
  }, [sidebarCollapsed]);

  const refreshMetadata = useCallback(async () => {
    metadataRequest.current?.abort();
    const request = new AbortController();
    metadataRequest.current = request;
    const { signal } = request;

    await Promise.all([
      canSeeSummary && fetchQuestionSummary({ signal }).then((data) => {
        if (!signal.aborted) setQuestionSummary({ data: data || EMPTY_SUMMARY });
      }, () => {
        if (!signal.aborted) setQuestionSummary((previous) => ({ data: previous.data }));
      }),
      canSeeAiScoring && fetchAiScoringStatus({ signal }).then((status) => {
        if (!signal.aborted) setAiStatus((previous) => status ?? previous ?? null);
      }).catch(() => {
        if (!signal.aborted) setAiStatus((previous) => previous ?? null);
      }),
      canSeeNotifications && fetchAdminAuditLogs({ signal }).then((audit) => {
        if (!signal.aborted) setAuditLogs(Array.isArray(audit) ? audit.map(normalizeAuditLogEntry).filter(Boolean) : []);
      }).catch(() => {
        if (!signal.aborted) setAuditLogs((previous) => previous ?? []);
      }),
    ]);
  }, [canSeeSummary, canSeeAiScoring, canSeeNotifications]);

  useEffect(() => {
    refreshMetadata();
    return () => metadataRequest.current?.abort();
  }, [refreshMetadata]);

  useEffect(() => {
    if (!redirectView) return;
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('view', redirectView);
      return next;
    }, { replace: true });
  }, [redirectView, setSearchParams]);

  useEffect(() => {
    if (!requiredTrack || requestedTrack === requiredTrack) return;
    const next = new URLSearchParams(searchParams);
    next.set('track', requiredTrack);
    setSearchParams(next, { replace: true });
  }, [requestedTrack, requiredTrack, searchParams, setSearchParams]);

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
      localStorage.setItem(APEX_PANEL_STORAGE.notificationsReadAt, String(now));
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
        localStorage.setItem(APEX_PANEL_STORAGE.hiddenNotifications, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const selectedTrackParams = requestedTrack === 'academic' || questionTrack === 'core' ? { track: questionTrack } : {};
  const setActiveView = (view) => setSearchParams({
    ...(view !== 'overview' && { view }),
    ...selectedTrackParams,
  });
  const openAdvancedFiles = () => {
    if (!window.matchMedia('(min-width: 64rem)').matches) setNavigationDrawerOpen(true);
    setSearchParams({
      view: 'file-manager',
      mode: 'advanced',
      ...selectedTrackParams,
    });
  };
  const selectFiles = (folder, collection) => {
    const next = new URLSearchParams(searchParams);
    if (folder === '/') next.delete('folder');
    else next.set('folder', folder);
    if (collection === 'all') next.delete('media');
    else next.set('media', collection);
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  };
  const handleSelectTask = (skill, task, track = questionTrack) => setSearchParams({
    view: 'questions', skill, task, track: getRequiredQuestionTrack(skill, task) ?? track,
  });
  const handleSelectQuestionTrack = (track) => {
    if (track === questionTrack) return;
    const next = new URLSearchParams(searchParams);
    next.set('track', track);
    if (activeView === 'questions') {
      const groups = getPracticeSkillGroupsForTrack(track);
      const group = groups.find(({ skill }) => skill === selectedSkill) ?? groups[0];
      const task = group.tasks.find(({ slug }) => slug === selectedTaskSlug) ?? group.tasks[0];
      next.set('skill', group.skill);
      next.set('task', task.slug);
      next.delete('questionCode');
      next.delete('editQuestion');
    }
    setSearchParams(next);
  };

  const handleLogout = () => {
    clearUserSession();
    navigate('/login');
  };

  const openNavigationDrawer = useCallback(() => setNavigationDrawerOpen(true), []);
  const closeNavigationDrawer = useCallback(() => setNavigationDrawerOpen(false), []);
  const pluginProps = {
    'power-seo': { darkMode, canUseMedia: canUse('file-manager'), user },
    'puck-editor': {
      path: canOpenRequestedView ? getPublicCmsPagePath(searchParams.get('page') ?? '/') : '/',
      onOpenNavigation: openNavigationDrawer,
      navigationOpen: navigationDrawerOpen,
      canEditPages: canUse('pages') || canUse('puck-editor'),
      canEditBlog: canUse('blog'),
    },
    'file-manager': {
      darkMode,
      advanced: advancedFiles,
      canDelete: canUse('file-manager.delete'),
      folderId: fileFolderId,
      advancedCollection: fileCollection,
      activeFolder: advancedFiles ? activeFileFolder : undefined,
      onRefreshStorage: advancedFiles ? fileStorage.refresh : undefined,
      onOpenAdvancedFiles: openAdvancedFiles,
    },
  };
  const dashboardHeight = editorActive ? 'fixed inset-0 overflow-hidden'
    : questionBankActive ? 'min-h-screen lg:h-dvh lg:min-h-0 lg:overflow-hidden' : 'min-h-screen';
  const activePagePin = canUse(activeView) ? getActiveNavigationPin(activeView, questionTrack, selectedSkill, selectedTaskSlug) : null;

  return <ApexPanelPagePins key={user?.id} accountId={user?.id} activePage={activePagePin}>
    <div
      data-apexpanel=""
      data-event-admin
      className={`flex flex-col transition-colors ${dashboardHeight} ${
        darkMode ? 'bg-[#090b0f] text-zinc-100' : 'bg-slate-50 text-slate-800'
      }`}
    >
      {/* ApexPanel topbar */}
      <header
        data-event-nav="admin"
        data-apexpanel-topbar={editorActive ? undefined : ''}
        className={`${editorActive ? 'hidden' : 'flex lg:sticky lg:top-0 lg:z-30'} shrink-0 flex-col justify-between gap-2.5 border-b px-3 py-2.5 shadow-xs transition-colors sm:px-6 md:h-16 md:flex-row md:items-center ${
          darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            ref={mobileNavigationTrigger}
            type="button"
            onClick={openNavigationDrawer}
            aria-label={advancedFiles ? 'Open file manager sidebar' : `Open ${APEX_PANEL_NAME} sidebar`}
            aria-expanded={navigationDrawerOpen}
            className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-zinc-700 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <Link to="/" className="inline-flex items-center hover:opacity-85 transition">
            <span className={`text-xl font-black tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              ninety<span className="text-cyan-500 font-extrabold">pte</span>
            </span>
          </Link>
          <span className="ml-1 inline-flex items-center gap-1 whitespace-nowrap rounded border border-zinc-700/70 bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white">
            <ShieldCheck aria-hidden="true" className="size-3.5 text-cyan-400" />
            {APEX_PANEL_NAME}
          </span>
        </div>

        <div role="group" aria-label={`${APEX_PANEL_NAME} actions`} className="relative z-20 flex flex-wrap items-center justify-end gap-1 sm:gap-2.5">
          {canUse('promotions') && (
            <DashboardToolbarAction label="Promotions" active={activeView === 'promotions'} aria-pressed={activeView === 'promotions'} onClick={() => setActiveView('promotions')}>
              <Megaphone aria-hidden="true" className="size-4" />
            </DashboardToolbarAction>
          )}
          {canUse('theme') && (
            <DashboardToolbarAction label="Website theme" active={activeView === 'theme'} aria-pressed={activeView === 'theme'} onClick={() => setActiveView('theme')}>
              <Palette aria-hidden="true" className="size-4" />
            </DashboardToolbarAction>
          )}
          {canSeeNotifications && (
            <DashboardToolbarAction
              label="Notifications"
              accessibleLabel={unreadNotificationsCount > 0 ? `Notifications, ${unreadNotificationsCount} unread` : 'Notifications'}
              active={notificationsOpen}
              aria-haspopup="dialog"
              onClick={handleOpenNotifications}
            >
              <Bell aria-hidden="true" className="size-4" />
              {unreadNotificationsCount > 0 && (
                <span aria-hidden="true" className="absolute -top-1 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[9px] font-bold tabular-nums text-white ring-2 ring-white dark:ring-[#0d0f12]">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </DashboardToolbarAction>
          )}
          <DashboardToolbarAction label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setPortalDarkMode((prev) => !prev)}>
            {darkMode ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
          </DashboardToolbarAction>
          {canAccessStudentPortal && (
            <DashboardToolbarAction label="Student portal" to="/dashboard">
              <Globe aria-hidden="true" className="size-4" />
            </DashboardToolbarAction>
          )}
          {user && (
            <DashboardProfileCard key={locationKey} user={user} profileActive={activeView === 'profile'}
              profileTo={canUse('profile') ? `?view=profile${questionTrack === 'core' ? '&track=core' : ''}` : undefined} />
          )}
          <DashboardToolbarAction label="Log out" danger aria-haspopup="dialog" onClick={() => setLogoutModalOpen(true)}>
            <LogOut aria-hidden="true" className="size-4" />
          </DashboardToolbarAction>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <ApexPanelSidebar
          darkMode={darkMode}
          canUse={canUse}
          activeView={activeView}
          selectedSkill={selectedSkill}
          selectedTaskSlug={selectedTaskSlug}
          questionTrack={questionTrack}
          questionGroups={questionGroups}
          summaryCounts={canUse('questions') ? summaryCounts : undefined}
          summaryLoading={canUse('questions') && summaryLoading}
          collapsed={sidebarCollapsed}
          setCollapsed={setSidebarCollapsed}
          drawerOpen={navigationDrawerOpen}
          mobileTriggerRef={mobileNavigationTrigger}
          onOpenDrawer={openNavigationDrawer}
          onCloseDrawer={closeNavigationDrawer}
          onSelectView={setActiveView}
          onSelectTask={handleSelectTask}
          onSelectQuestionTrack={handleSelectQuestionTrack}
          fileNavigation={advancedFiles ? {
            storage: fileStorage,
            activeFolder: activeFileFolder,
            folderId: activeFileFolder?.id ?? fileFolderId,
            collection: fileCollection,
            onBack: () => setActiveView('file-manager'),
            onOpenFolder: (folder) => selectFiles(folder, 'all'),
            onSelectCollection: (collection) => selectFiles(fileFolderId, collection),
          } : undefined}
        />

        <main data-event-admin-main={editorActive ? undefined : ''} data-question-bank-scroll={questionBankActive ? '' : undefined} className={`min-w-0 flex-1 ${editorActive ? 'flex min-h-0 flex-col overflow-hidden' : 'overflow-y-auto p-5 sm:p-8'} ${
          activeView === 'power-seo' ? '[scrollbar-gutter:stable]' : questionBankActive || activeView === 'payments' ? 'lg:[scrollbar-gutter:stable]' : ''
        }`}>
          <div key={activeView} className={editorActive ? 'flex min-h-0 flex-1 flex-col' : `apexpanel-panel-enter mx-auto ${plugin?.wide || ['payments', 'referrals', 'sidebar-banners', 'dashboard-content'].includes(activeView) ? 'max-w-[1440px]' : 'max-w-5xl'} ${
            questionBankActive ? 'lg:flex lg:h-full lg:flex-col' : ''
          }`}>
            {routeView && !canOpenRequestedView && !retiredView && !editorActive && <p role="status" className="mb-4 text-sm">You do not have access to the requested dashboard area.</p>}
            {!activeView && <h1 className="text-2xl font-extrabold">{APEX_PANEL_NAME}</h1>}
            {activeView === 'overview' && (
              <ApexPanelOverview
                darkMode={darkMode}
                canUse={canUse}
                summaryCounts={summaryCounts}
                summaryLoading={summaryLoading}
                questionTrack={questionTrack}
                questionGroups={questionGroups}
                aiStatus={aiStatus}
                onSelectTask={handleSelectTask}
                onSelectAiScoring={() => setActiveView('ai-scoring')}
                onSelectView={setActiveView}
                onSelectPromotions={() => setActiveView('promotions')}
                onSelectTheme={() => setActiveView('theme')}
              />
            )}

            {activeView === 'users' && <UsersDirectoryPanel darkMode={darkMode} canManageRoles={superAdmin}
              canSeeBilling={canUse('users.billing')} canSeeLearningContent={canUse('users.learning-content')}
              canReviewMocks={canUse('users.mock-review')} canSeeSupport={canUse('users.support')} canSeeReferrals={canUse('referrals')}
              canRecoverLearning={canUse('users.learning-recovery')} />}

            {activeView === 'profile' && <ApexPanelProfile key={user.id} />}
            {activeView === 'roles' && <RolesPanel darkMode={darkMode} />}
            {activeView === 'support' && <SupportPanel isAdmin={superAdmin} canRecover={canUse('recovery')} />}
            {activeView === 'contact-us' && <Suspense fallback={<div role="status" className="px-1 py-2 text-sm">Loading Contact Us…</div>}>
              <ContactInboxPanel canPurge={canUse('contact-us.purge')} />
            </Suspense>}
            {activeView === 'recovery' && <LearningRecoveryPanel canSeeBilling={canUse('users.billing')} />}
            {activeView === 'settings' && <SettingsPanel canUse={canUse} canManageWebsite={superAdmin} canManageAdministrators={user.isWebsiteOwner} sidebarCollapsed={sidebarCollapsed}
              onSidebarChange={setSidebarCollapsed} onSelectView={setActiveView} />}

            {activeView === 'ai-scoring' && <AiScoringPanel darkMode={darkMode} />}

            {activeView === 'pages' && <PagesPanel archiveOnly={!canUse('pages')} />}

            {activeView === 'blog' && <BlogPanel />}

            {activeView === 'jobs' && <JobsPanel canPublish={superAdmin} />}

            {activeView === 'mock-tests' && <MockTestsPanel darkMode={darkMode}
              canAuthor={hasMockCatalogPermission(user, 'author')} canPublish={hasMockCatalogPermission(user, 'publish')}
              canOpenQuestionBank={canUse('questions')} />}

            {activeView === 'promotions' && <PromotionsManagerPanel darkMode={darkMode} canSeeDiscounts={canUse('discounts')} />}
            {activeView === 'sidebar-banners' && <SidebarBannersPanel key={searchParams.get('video') || 'lineup'} requestedVideoId={searchParams.get('video')}
              canManagePromotions={canUse('promotions')} canManageVideos={canUse('dashboard-content')} />}
            {activeView === 'dashboard-content' && <DashboardContentPanel key={searchParams.get('video') || searchParams.get('videoTrack') || 'library'}
              requestedVideoId={searchParams.get('video')} initialTrack={['academic', 'core'].includes(searchParams.get('videoTrack')) ? searchParams.get('videoTrack') : undefined} />}
            {activeView === 'referrals' && <ReferralsPanel />}

            {activeView === 'payments' && (
              <PaymentsPanel darkMode={darkMode} canRecycle={superAdmin} canConfirm={canUse('payments.confirm')} />
            )}

            {activeView === 'vouchers' && <VouchersPanel canSeePearson={canSeePearsonVouchers} canSeeMock={canSeeMockVouchers}
              canManagePearson={hasVoucherPermission(user, 'managePearson')} canManageMock={superAdmin} canRecycle={superAdmin} />}

            {activeView === 'discounts' && (
              <Suspense fallback={<CyanBarsLoader label="Loading discounts" />}>
                <DiscountsPanel canManage={canUse('discounts.manage')} canRecycle={superAdmin} canRedeem={canUse('discounts.redeem')}
                  canSeeUsers={canUse('users')} canSeeUserBilling={canUse('users.billing')} canSeePromotions={canUse('promotions')} />
              </Suspense>
            )}

            {activeView === 'theme' && <ThemeManagerPanel darkMode={darkMode} />}

            {PluginPanel && (
              <Suspense fallback={activeView === 'puck-editor' ? null : <CyanBarsLoader label={`Loading ${plugin.label}`} className={editorActive ? 'flex-1' : ''} />}>
                <PluginPanel {...pluginProps[activeView]} />
              </Suspense>
            )}

            {questionBankActive && (
              <QuestionBankManager
                key={`${questionTrack}-${selectedSkill}-${selectedTaskSlug}`}
                darkMode={darkMode}
                skill={selectedSkill}
                taskSlug={selectedTaskSlug}
                track={questionTrack}
                onSelectTrack={handleSelectQuestionTrack}
                canDelete={canUse('questions.delete')}
                canExport={superAdmin}
                onDataChanged={refreshMetadata}
              />
            )}
          </div>
        </main>
      </div>

      <ApexPanelNotificationsSidebar
        isOpen={canSeeNotifications && notificationsOpen}
        darkMode={darkMode}
        notifications={combinedNotifications}
        loading={auditLogs === null}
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
  </ApexPanelPagePins>;
}
