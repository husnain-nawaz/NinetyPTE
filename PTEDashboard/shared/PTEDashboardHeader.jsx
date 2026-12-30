import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Crown,
  Gift,
  Headphones,
  Languages,
  LogOut,
  Menu,
  Moon,
  Pencil,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { useStoredAuthUser } from '../../frontend/src/hooks/useStoredAuthUser';
import { Shimmer } from '../../frontend/src/components/common/LoadingSkeleton';
import { DashboardMetric } from './home/DashboardMetric';
import { APEX_PANEL_NAME, APEX_PANEL_PATH } from '../../backend/shared/apexPanel.js';
import { formatAccountNumber } from '../../backend/shared/accountNumber.js';
import { isDashboardSubscriptionActive } from '../../backend/shared/dashboardSubscription.js';
import DashboardPromoSlot from '../../frontend/src/promotions/DashboardPromoSlot';
import { canAccessApexPanel, clearUserSession, verifyDashboardSession } from '../../frontend/src/utils/auth';
import AcademicPracticeMegaMenu from '../PTEAcademic/navigation/AcademicPracticeMegaMenu';
import CorePracticeMegaMenu from '../PTECore/navigation/CorePracticeMegaMenu';
import LogoutConfirmModal from './profile/LogoutConfirmModal';
import NotificationsDrawer from './NotificationsDrawer';
import { INITIAL_NOTIFICATIONS } from './notificationsData';
import { isPortalHomePath, usePortal } from './portalContext';
import useStudentNotificationInbox from './useStudentNotificationInbox';
import useStudentLiveData from './analytics/useStudentLiveData';
import { readDashboardSubscription } from './home/dashboardHomeApi';

const EXAM_TRACK_OPTIONS = [
  { id: 'academic', label: 'PTE A / UKVI' },
  { id: 'core', label: 'PTE Core' },
];

/**
 * Shared announcement bar + white portal navbar across PTEAcademic and PTECore,
 * managing the exam track switcher (PTE A / UKVI vs PTE Core), notifications drawer, and profile menu.
 */
export default function PTEDashboardHeader({ homeAccount }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { portalMode, setPortalMode, portalDarkMode: darkMode, setPortalDarkMode } = usePortal();
  const currentUser = useStoredAuthUser();
  const { data: membership, pending: membershipPending } = useStudentLiveData(readDashboardSubscription, { enabled: !homeAccount });
  const subscriptionPending = homeAccount?.subscriptionPending ?? membershipPending;
  const referralDays = homeAccount?.referralDays ?? membership?.referralDaysRemaining;
  const plan = homeAccount ? homeAccount.plan : membership && (membership.staffAccess ? 'Staff'
    : isDashboardSubscriptionActive(membership.subscription) ? 'Premium' : 'Free');
  const user = currentUser || {};
  const accountNumber = formatAccountNumber(user.accountNumber);
  const [verifiedAdminUser, setVerifiedAdminUser] = useState(null);
  const dashboardAccess = Boolean(currentUser && currentUser === verifiedAdminUser);
  const practiceButtonRef = useRef(null);
  const mobilePracticeButtonRef = useRef(null);
  const practiceMenuRef = useRef(null);
  const profileRef = useRef(null);

  const [practiceOpen, setPracticeOpen] = useState(false);
  const [variantOpen, setVariantOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notificationsDrawerId = useId();
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const recruitmentInbox = useStudentNotificationInbox(currentUser?.id, 'job-applications');
  const voucherInbox = useStudentNotificationInbox(currentUser?.id, 'vouchers');
  const inboxes = [recruitmentInbox, voucherInbox];
  const inboxPending = inboxes.some((inbox) => inbox.pending);
  const inboxItems = inboxes.flatMap((inbox) => inbox.notifications.map((item) => ({ ...item, update: inbox.update })));
  const allNotifications = [...inboxItems.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), ...notifications];

  useEffect(() => {
    if (!canAccessApexPanel(currentUser)) return;
    const request = new AbortController();
    verifyDashboardSession(currentUser.id, request.signal).then((verified) => {
      if (!request.signal.aborted) setVerifiedAdminUser(verified ? currentUser : null);
    });
    return () => request.abort();
  }, [currentUser]);

  useEffect(() => {
    const handleNewNotification = (event) => {
      if (!event?.detail) return;
      setNotifications((prev) => [event.detail, ...prev]);
    };
    window.addEventListener('ninetypte-notification', handleNewNotification);
    return () => window.removeEventListener('ninetypte-notification', handleNewNotification);
  }, []);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const unreadCount = allNotifications.filter((item) => item.unread).length;

  function openNotifications() {
    setNotifOpen(true);
    for (const inbox of inboxes) if (!inbox.pending) inbox.refresh();
  }

  async function deleteNotification(id) {
    const item = inboxItems.find((notification) => notification.id === id);
    if (item) return item.update('dismiss', item.inboxId);
    setNotifications((previous) => previous.filter((notification) => notification.id !== id));
    return true;
  }

  async function deleteAllNotifications() {
    const updated = await Promise.all(inboxes.filter((inbox) => inbox.notifications.length).map((inbox) => inbox.update('dismiss')));
    if (updated.some((success) => !success)) return false;
    setNotifications([]);
    return true;
  }

  function markNotificationRead(id) {
    const item = inboxItems.find((notification) => notification.id === id);
    if (item) {
      if (item.unread) void item.update('read', item.inboxId);
      return;
    }
    setNotifications((previous) => previous.map((notification) => notification.id === id ? { ...notification, unread: false } : notification));
  }

  function readAllNotifications() {
    for (const inbox of inboxes) if (inbox.notifications.some((item) => item.unread)) void inbox.update('read');
    setNotifications((previous) => previous.map((item) => ({ ...item, unread: false })));
  }
  const isCoreMode = portalMode === 'core';
  const activeTrackLabel = isCoreMode ? 'PTE Core' : 'PTE A / UKVI';

  const handleCopyAccountNumber = async () => {
    if (!accountNumber || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(accountNumber);
    } catch {
      return;
    }
    setIdCopied(true);
    setTimeout(() => setIdCopied(false), 1800);
  };

  const handleToggleDarkMode = () => {
    setPortalDarkMode((prev) => !prev);
  };

  const isHomeRoute = isPortalHomePath(location.pathname);

  const homePath = isCoreMode ? '/v1/core/dashboard' : '/dashboard';
  const mockTestsPath = isCoreMode
    ? '/v1/core/mock-test/mock-test-list'
    : '/v1/mock-test/mock-test-list';
  const buyPath = isCoreMode ? '/v1/core/buy-subscription' : '/v1/buy-subscription';
  const contactPath = isCoreMode ? '/v1/core/contact' : '/v1/contact';
  const isMockTestRoute = location.pathname.includes('/mock-test');
  const isBuyRoute =
    location.pathname.includes('buy-subscription') ||
    location.pathname.includes('buy/subscription');

  useEffect(() => {
    if (!practiceOpen && !profileOpen) return;
    const dismissOutside = ({ target }) => {
      if (profileOpen && !profileRef.current?.contains(target)) setProfileOpen(false);
      if (
        practiceOpen &&
        !practiceButtonRef.current?.contains(target) &&
        !mobilePracticeButtonRef.current?.contains(target) &&
        !practiceMenuRef.current?.contains(target)
      ) {
        setPracticeOpen(false);
      }
    };
    const dismissOnEscape = event => {
      if (event.key === 'Escape') {
        setPracticeOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('click', dismissOutside, true);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [practiceOpen, profileOpen]);

  const handleSelectTrack = (nextTrack) => {
    setPortalMode(nextTrack);
    setVariantOpen(false);
    setPracticeOpen(false);
    setMobileMenuOpen(false);
    navigate(nextTrack === 'core' ? '/v1/core/dashboard' : '/dashboard');
  };

  const handleLogout = () => {
    clearUserSession();
    navigate('/login');
  };

  return (
    <>
      <div className="sticky top-0 z-40">
        <DashboardPromoSlot placement="top-bar" />

        {/* Main Portal Header */}
        <header
          data-event-nav="student"
          className={`relative border-b px-2.5 transition-colors min-[370px]:px-4 sm:px-6 lg:px-8 ${
            darkMode
              ? 'bg-[#0d0f12] border-zinc-800 text-zinc-200'
              : 'bg-white border-slate-200/90 text-slate-800'
          }`}
        >
          <div className="max-w-[1440px] mx-auto h-[72px] flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-7">
              <Link to="/" className="inline-flex items-center gap-0.5 shrink-0">
                <span
                  className={`text-[22px] font-black tracking-tighter min-[370px]:text-[26px] ${
                    darkMode ? 'text-white' : 'text-[#0f3554]'
                  }`}
                >
                  ninety<span className="text-theme-primary dark:text-theme-dark-accent">pte</span>
                </span>
              </Link>

              {/* Portal Desktop Navigation */}
              <nav
                className={`hidden lg:flex items-center gap-6 text-sm font-medium ${
                  darkMode ? 'text-zinc-300' : 'text-slate-600'
                }`}
              >
                <Link
                  to={homePath}
                  className={isHomeRoute ? 'text-[#00b4c6] font-semibold' : 'hover:text-[#00b4c6] transition'}
                >
                  Home
                </Link>

                <div className="py-5">
                  <button
                    ref={practiceButtonRef}
                    type="button"
                    onClick={() => setPracticeOpen((prev) => !prev)}
                    aria-expanded={practiceOpen}
                    className={`flex items-center gap-1 transition cursor-pointer ${
                      practiceOpen ? 'text-[#00b4c6] font-semibold' : 'hover:text-[#00b4c6]'
                    }`}
                  >
                    <span>Practice</span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${practiceOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>

                <Link
                  to={mockTestsPath}
                  className={isMockTestRoute ? 'text-[#00b4c6] font-semibold' : 'hover:text-[#00b4c6] transition'}
                >
                  Mock Tests
                </Link>

                <Link
                  to={buyPath}
                  className={isBuyRoute ? 'text-[#00b4c6] font-semibold' : 'hover:text-[#00b4c6] transition'}
                >
                  Buy
                </Link>

                <Link
                  to="/book-exam"
                  className={`inline-flex items-center gap-2 rounded-full border pl-3.5 pr-2 py-1.5 hover:border-cyan-400 transition shadow-2xs ${
                    darkMode ? 'border-zinc-700 bg-[#1a1d24]' : 'border-slate-200 bg-white'
                  }`}
                >
                  <Calendar className={`w-4 h-4 ${darkMode ? 'text-cyan-400' : 'text-[#0d5488]'}`} />
                  <span
                    className={`text-xs sm:text-[13px] font-semibold ${
                      darkMode ? 'text-zinc-100' : 'text-slate-700'
                    }`}
                  >
                    Book Exam
                  </span>
                  {!homeAccount && <span className="rounded-full bg-[#e53935] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Save Rs 7,100
                  </span>}
                </Link>
              </nav>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-1 min-[440px]:gap-3 sm:gap-3.5">
              <button
                type="button"
                title="Portal Language: English"
                className={`hidden sm:inline-flex p-2 rounded-lg transition cursor-pointer ${
                  darkMode
                    ? 'text-zinc-300 hover:text-white hover:bg-zinc-800'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Languages className="w-[18px] h-[18px]" />
              </button>

              {/* Notifications Bell */}
              <button
                type="button"
                onClick={openNotifications}
                aria-label="Open notifications"
                aria-haspopup="dialog"
                aria-controls={notificationsDrawerId}
                aria-expanded={notifOpen}
                className={`p-2 rounded-lg relative transition cursor-pointer ${
                  darkMode
                    ? 'text-zinc-300 hover:text-white hover:bg-zinc-800'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0d0f12]" />
                )}
                {isHomeRoute && unreadCount === 0 && inboxPending && (
                  <Shimmer className="absolute right-1.5 top-1.5 size-2 rounded-full ring-2 ring-white dark:ring-[#0d0f12]" />
                )}
              </button>

              {/* PTE A / UKVI vs PTE Core Switcher Pill */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setVariantOpen((prev) => !prev)}
                  aria-expanded={variantOpen}
                  aria-label="Switch exam dashboard"
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition sm:gap-2 sm:px-4 sm:text-[13px] ${
                    darkMode
                      ? 'bg-[#1a1f28] dark:hover:bg-zinc-800 text-zinc-100 border border-zinc-700/80'
                      : 'bg-theme-accent-soft hover:bg-theme-primary/15 text-theme-secondary'
                  }`}
                >
                  <span className="hidden min-[440px]:inline">{activeTrackLabel}</span>
                  <span className="min-[440px]:hidden">{isCoreMode ? 'PTE Core' : 'PTE A'}</span>
                  <ChevronDown
                    className={`size-3.5 shrink-0 transition-transform ${variantOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {variantOpen && (
                  <div
                    onMouseLeave={() => setVariantOpen(false)}
                    className={`absolute right-0 top-full mt-2 w-40 rounded-xl border py-1.5 shadow-xl z-50 overflow-hidden ${
                      darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-100 bg-white'
                    }`}
                  >
                    {EXAM_TRACK_OPTIONS.map((option) => {
                      const selected = portalMode === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleSelectTrack(option.id)}
                          className={`block w-full px-4 py-2.5 text-center text-xs sm:text-[13px] transition cursor-pointer ${
                            selected
                              ? 'bg-theme-accent-soft font-semibold text-theme-secondary dark:bg-theme-primary/15 dark:text-theme-dark-accent'
                              : darkMode
                                ? 'text-zinc-300 hover:bg-zinc-800'
                                : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Refer & Earn Pill */}
              <Link
                to="/v1/profile/share-and-earn"
                className={`hidden md:inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs sm:text-[13px] font-semibold transition cursor-pointer ${
                  darkMode
                    ? 'border-zinc-700/80 bg-[#1a1f28] text-zinc-100 hover:border-cyan-400'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400'
                }`}
              >
                <span>Refer &amp; Earn</span>
                <Gift aria-hidden="true" className={`w-4 h-4 ${darkMode ? 'text-zinc-300' : 'text-slate-500'}`} />
                <span className={`font-counter font-bold ${darkMode ? 'text-white' : 'text-slate-800'}`}>
                  <DashboardMetric pending={subscriptionPending} value={referralDays} format="count" className="w-4" />
                </span>
              </Link>

              {/* Student ID + Premium + Avatar Menu */}
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-label="Profile menu"
                  aria-expanded={profileOpen}
                  className={`flex items-center gap-2.5 rounded-full pl-2 pr-1 py-1 transition cursor-pointer ${
                    darkMode ? 'hover:bg-zinc-800/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="hidden sm:block text-right leading-tight">
                    {accountNumber && <div className={`text-xs font-bold tabular-nums ${darkMode ? 'text-theme-dark-accent' : 'text-theme-secondary'}`}>{accountNumber}</div>}
                    {subscriptionPending ? <Shimmer className="mt-1 ml-auto h-2.5 w-12" />
                      : plan && <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-theme-secondary dark:text-theme-dark-accent">
                        {plan === 'Premium' && <Crown aria-hidden="true" className="size-3" />}
                        {plan}
                      </div>}
                  </div>
                  <div className="grid size-10 place-items-center rounded-full border-2 border-theme-primary bg-theme-secondary text-sm font-bold text-theme-on-secondary shadow-xs">
                    {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                </button>

                {profileOpen && (
                  <div
                    className={`absolute right-0 top-full mt-2 w-72 rounded-2xl border p-3.5 shadow-2xl z-50 text-xs sm:text-[13px] space-y-2 ${
                      darkMode
                        ? 'border-zinc-800 bg-[#181a1f] text-zinc-200'
                        : 'border-slate-200/90 bg-white text-slate-700'
                    }`}
                  >
                    <div
                      className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 ${
                        darkMode
                          ? 'bg-[#20242c] border-zinc-700/80'
                          : 'bg-slate-50/90 border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-theme-secondary text-base font-bold text-theme-on-secondary shadow-2xs">
                          {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`font-extrabold text-sm truncate ${
                              darkMode ? 'text-white' : 'text-slate-800'
                            }`}
                          >
                            {user.name || 'NinetyPTE Student'}
                          </p>
                          {accountNumber && <div
                            className={`flex items-center gap-1 text-[11px] mt-0.5 ${
                              darkMode ? 'text-zinc-400' : 'text-slate-500'
                            }`}
                          >
                            <span>Account {accountNumber}</span>
                            <button
                              type="button"
                              onClick={handleCopyAccountNumber}
                              aria-label="Copy account number"
                              className="grid size-8 shrink-0 cursor-pointer place-items-center text-slate-400 hover:text-[#0c4a7e]"
                            >
                              {idCopied ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>}
                        </div>
                      </div>

                      <Link
                        to="/v1/profile/my-profile"
                        onClick={() => setProfileOpen(false)}
                        aria-label="Edit profile"
                        className={`p-1.5 rounded-lg transition shrink-0 ${
                          darkMode
                            ? 'text-zinc-400 hover:bg-zinc-700 hover:text-cyan-300'
                            : 'text-slate-500 hover:bg-white hover:text-[#0c4a7e]'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <div className={`divide-y ${darkMode ? 'divide-zinc-800' : 'divide-slate-100'}`}>
                      {dashboardAccess && (
                        <Link
                          to={APEX_PANEL_PATH}
                          onClick={() => setProfileOpen(false)}
                          className={`flex items-center gap-3 px-2.5 py-2.5 font-semibold transition ${
                            darkMode ? 'text-cyan-300 hover:bg-cyan-950/40' : 'text-[#087c8c] hover:bg-cyan-50'
                          }`}
                        >
                          <ShieldCheck className="size-4 shrink-0" />
                          <span>{APEX_PANEL_NAME}</span>
                        </Link>
                      )}

                      <Link
                        to="/mobile-app"
                        onClick={() => setProfileOpen(false)}
                        className={`flex items-center gap-3 px-2.5 py-2.5 font-medium transition ${
                          darkMode ? 'text-zinc-200 hover:text-cyan-300' : 'text-slate-700 hover:text-[#0c4a7e]'
                        }`}
                      >
                        <Smartphone className="w-4 h-4 opacity-70" />
                        <span>Mobile App</span>
                      </Link>

                      <Link
                        to={contactPath}
                        onClick={() => setProfileOpen(false)}
                        className={`flex items-center gap-3 px-2.5 py-2.5 font-medium transition ${
                          darkMode ? 'text-zinc-200 hover:text-cyan-300' : 'text-slate-700 hover:text-[#0c4a7e]'
                        }`}
                      >
                        <Headphones className="w-4 h-4 opacity-70" />
                        <span>Help Desk</span>
                      </Link>

                      <div
                        className={`flex items-center justify-between px-2.5 py-2.5 font-medium ${
                          darkMode ? 'text-cyan-400' : 'text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Moon className="w-4 h-4 opacity-75" />
                          <span>Dark Mode</span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={darkMode}
                          aria-label="Toggle dark mode"
                          onClick={handleToggleDarkMode}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                            darkMode ? 'bg-[#3dc8c1]' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                              darkMode ? 'translate-x-4' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setLogoutModalOpen(true);
                        }}
                        className="flex w-full items-center gap-3 px-2.5 py-2.5 text-left font-medium text-slate-700 hover:text-rose-600 transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-slate-500" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="Toggle portal menu"
              >
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {/* Full-Width Mega Menu matching active portal mode */}
          {practiceOpen && (
            <div ref={practiceMenuRef}>
              {isCoreMode ? (
                <CorePracticeMegaMenu onClose={() => setPracticeOpen(false)} />
              ) : (
                <AcademicPracticeMegaMenu onClose={() => setPracticeOpen(false)} />
              )}
            </div>
          )}
        </header>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div
            className={`lg:hidden border-b px-5 py-4 space-y-2.5 text-xs font-semibold shadow-md ${
              darkMode
                ? 'bg-[#14171c] border-zinc-800 text-zinc-200'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <Link to={homePath} onClick={() => setMobileMenuOpen(false)} className="block text-[#00b4c6]">
              Home ({activeTrackLabel})
            </Link>
            <button
              ref={mobilePracticeButtonRef}
              type="button"
              className="block"
              onClick={() => {
                setMobileMenuOpen(false);
                setPracticeOpen((prev) => !prev);
              }}
            >
              Practice
            </button>
            <Link
              to={isCoreMode ? '/v1/core/practice/speaking/read-aloud' : '/v1/practice/speaking/read-aloud'}
              onClick={() => setMobileMenuOpen(false)}
              className="block"
            >
              Speaking Practice
            </Link>
            <Link
              to={isCoreMode ? '/v1/core/practice/writing/write-email' : '/v1/practice/writing/write-essay'}
              onClick={() => setMobileMenuOpen(false)}
              className="block"
            >
              Writing Practice
            </Link>
            <Link
              to={isCoreMode ? '/v1/core/practice/reading/reading-writing-fill-in-the-blanks' : '/v1/practice/reading/reading-writing-fill-in-the-blanks'}
              onClick={() => setMobileMenuOpen(false)}
              className="block"
            >
              Reading Practice
            </Link>
            <Link
              to={isCoreMode ? '/v1/core/practice/listening/write-from-dictation' : '/v1/practice/listening/write-from-dictation'}
              onClick={() => setMobileMenuOpen(false)}
              className="block"
            >
              Listening Practice
            </Link>
            <Link
              to={mockTestsPath}
              onClick={() => setMobileMenuOpen(false)}
              className={isMockTestRoute ? 'block text-[#00b4c6]' : 'block'}
            >
              Mock Tests
            </Link>
            <Link to={buyPath} onClick={() => setMobileMenuOpen(false)} className="block">
              Buy Subscription
            </Link>
            <Link to="/book-exam" onClick={() => setMobileMenuOpen(false)} className="block text-[#0d5488]">
              Book Exam{!homeAccount && ' (Save Rs 7,100)'}
            </Link>
            {dashboardAccess && (
              <Link to={APEX_PANEL_PATH} onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 font-semibold text-[#087c8c] dark:text-cyan-300">
                <ShieldCheck className="size-4 shrink-0" />
                {APEX_PANEL_NAME}
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setLogoutModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-rose-600 pt-1 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              Logout ({user.email})
            </button>
          </div>
        )}
      </div>

      <NotificationsDrawer
        id={notificationsDrawerId}
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={allNotifications}
        pending={inboxPending}
        onDeleteOne={deleteNotification}
        onDeleteAll={deleteAllNotifications}
        onMarkOneRead={markNotificationRead}
        onReadAll={readAllNotifications}
      />

      <LogoutConfirmModal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={handleLogout}
      />
    </>
  );
}
