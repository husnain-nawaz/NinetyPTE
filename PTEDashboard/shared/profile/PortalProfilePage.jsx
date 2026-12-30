import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardList,
  FilePenLine,
  Gift,
  History,
  Info,
  Settings,
  Ticket,
  Trash2,
  User,
} from 'lucide-react';
import { clearUserSession } from '../../../frontend/src/utils/auth';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import LogoutConfirmModal from './LogoutConfirmModal';
import {
  ProfileDetailsSection,
  ProfileNotificationSection,
  ProfilePaymentHistorySection,
  ProfilePlanInfoSection,
  ProfileSettingsSection,
} from './ProfileSections';
import ProfileSidebar from './ProfileSidebar';
import ProfileResetSection from './ProfileResetSection';
import ProfileDeleteSection from './ProfileDeleteSection';
import ShareAndEarnSection from './ShareAndEarnSection';
import ProfileVouchersSection from './ProfileVouchersSection';

const PROFILE_META = {
  'my-profile': { title: 'Profile Details', Icon: User },
  notification: { title: 'Notification', Icon: Bell },
  'plan-info': { title: 'Plan Information', Icon: ClipboardList },
  'payment-history': { title: 'Payment History', Icon: History },
  vouchers: { title: 'My Vouchers', Icon: Ticket },
  'share-and-earn': { title: 'Share and Earn', Icon: Gift, showInfo: true, showGuide: true },
  settings: { title: 'Settings', Icon: Settings },
  reset: { title: 'Reset Learning History', Icon: FilePenLine },
  delete: { title: 'Delete Profile', Icon: Trash2 },
};

const SECTION_COMPONENTS = {
  'my-profile': ProfileDetailsSection,
  notification: ProfileNotificationSection,
  'plan-info': ProfilePlanInfoSection,
  'payment-history': ProfilePaymentHistorySection,
  vouchers: ProfileVouchersSection,
  'share-and-earn': ShareAndEarnSection,
  settings: ProfileSettingsSection,
  reset: ProfileResetSection,
  delete: ProfileDeleteSection,
};

/**
 * Unified student profile & account workspace supporting all /v1/profile/* pages.
 */
export default function PortalProfilePage({ defaultSection = 'my-profile' }) {
  const { section } = useParams();
  const navigate = useNavigate();
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [showShareInfo, setShowShareInfo] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const activeSection = PROFILE_META[section] ? section : defaultSection;
  const voucherView = activeSection === 'vouchers';
  const meta = PROFILE_META[activeSection] || PROFILE_META['my-profile'];
  const ActiveSectionComponent = SECTION_COMPONENTS[activeSection] || ProfileDetailsSection;
  const TitleIcon = meta.Icon;

  const handleConfirmLogout = () => {
    clearUserSession();
    setLogoutModalOpen(false);
    navigate('/login');
  };

  return (
    <div data-voucher-profile={voucherView ? '' : undefined} className={`group flex min-h-screen flex-col bg-[#f5f7fb] font-sans text-slate-800 ${voucherView ? 'dark:bg-zinc-950 dark:text-zinc-100' : ''}`}>
      <PTEDashboardHeader />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex items-center gap-3">
            <span className={`flex size-9 items-center justify-center rounded-full bg-[#e5f0fa] text-[#0c4a7e] shadow-2xs ${voucherView ? 'dark:bg-sky-400/10 dark:text-sky-200' : ''}`}>
              <TitleIcon className="w-4 h-4" />
            </span>
            <div className="flex items-center gap-2">
              <h1 className={`text-lg font-extrabold text-[#0c4a7e] sm:text-xl ${voucherView ? 'dark:text-zinc-100' : ''}`}>{meta.title}</h1>
              {meta.showInfo && (
                <button
                  type="button"
                  onClick={() => setShowShareInfo((prev) => !prev)}
                  aria-label="About Share and Earn"
                  className="text-[#0c4a7e]/75 hover:text-[#0097a7] cursor-pointer"
                >
                  <Info className="w-4 h-4" />
                </button>
              )}
            </div>

            {showShareInfo && meta.showInfo && (
              <div className="absolute left-0 top-full mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600 shadow-lg z-30">
                Earn Premium days when someone joins through your link and completes their first eligible paid plan purchase.
              </div>
            )}
          </div>

          {voucherView && <button type="button" aria-expanded={profileMenuOpen} aria-controls="voucher-profile-menu" onClick={() => setProfileMenuOpen((open) => !open)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0b4a7b] focus-visible:outline-2 focus-visible:outline-cyan-600 lg:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-sky-200">
            Profile sections <ChevronDown aria-hidden="true" className={`size-4 ${profileMenuOpen ? 'rotate-180' : ''}`} />
          </button>}

          {meta.showGuide && (
            <Link
              to="/v1/youtube-videos/1"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0d5488] hover:bg-[#093e66] px-4 py-2 text-xs sm:text-[13px] font-bold text-white shadow-xs transition"
            >
              <BookOpen className="w-4 h-4" />
              <span>Guide</span>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div id={voucherView ? 'voucher-profile-menu' : undefined} className={`lg:col-span-3 ${voucherView && !profileMenuOpen ? 'hidden lg:block' : ''}`}>
            <ProfileSidebar
              activeSection={activeSection}
              onOpenLogout={() => setLogoutModalOpen(true)}
            />
          </div>

          <div className="lg:col-span-9">
            <ActiveSectionComponent />
          </div>
        </div>
      </main>

      <PTEDashboardTealFooter />

      <LogoutConfirmModal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
}
