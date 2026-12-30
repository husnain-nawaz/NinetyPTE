import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { isAuthRoutePath, monitorAuthSession, restoreOrVerifySession, saveCommunityResponsePrivacy } from './utils/auth';
import { readBrowserProfilePreferences } from './utils/browserProfilePreferences';
import { useStoredAuthUser } from './hooks/useStoredAuthUser';
import { ACCOUNT_RESTRICTED_PATH } from '../../backend/shared/accountAccess.js';
import { APEX_PANEL_PATH, isApexPanelPath } from '../../backend/shared/apexPanel.js';
import GuestOnlyRoute from './components/auth/GuestOnlyRoute';
import ScrollRestoration from './components/common/ScrollRestoration';
import RouteErrorBoundary from './components/common/RouteErrorBoundary';
import Navbar from './components/navbar/Navbar';
import Footer from './components/landing/Footer';
import { EVENT_THEME_PREVIEW_PARAM, useEventRoutePreview } from './theme/useEventRoutePreview';
import PublicSupportChat from './components/landing/PublicSupportChat';
import { ThemeProvider } from './theme';
import { DashboardPromoSlot, PromoOverlayRenderer, PromotionsProvider } from './promotions';
import { NotificationProvider } from './notifications';
import ApexPanelRoute from '../../ApexPanel/ApexPanelRoute';
import CyanBarsLoader from '../../PTEDashboard/shared/CyanBarsLoader';
import PortalProvider from '../../PTEDashboard/shared/PortalProvider';
import ProtectedRoute from '../../PTEDashboard/shared/ProtectedRoute';
import { getPublicPagePath } from '../../backend/shared/publicPages.js';
import { getLandingPagePath, getManagedPuckPagePath, getPublicCmsPagePath } from '../../backend/shared/cmsPages.js';
import { SEO_PREVIEW_PARAM } from '../../ApexPanel/plugins/power-seo/auditPreview';
import { applyPageHead } from '../../ApexPanel/plugins/power-seo/applyPageHead';
import PublishedPageSections from '../../ApexPanel/plugins/puck/PublishedPageSections';
import { PUCK_BASE_PREVIEW_PARAM } from '../../ApexPanel/plugins/puck/puckEditorRoute';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const BookExamPage = lazy(() => import('./pages/BookExamPage'));
const MobileAppPage = lazy(() => import('./pages/MobileAppPage'));
const InstituteSoftwarePage = lazy(() => import('./pages/InstituteSoftwarePage'));
const AboutPTEPage = lazy(() => import('./pages/AboutPTEPage'));
const AboutUsPage = lazy(() => import('./pages/AboutUsPage'));
const EventsPage = lazy(() => import('./pages/EventsPage'));
const PTEJobsPage = lazy(() => import('./pages/PTEJobsPage'));
const TrainTheTrainerPage = lazy(() => import('./pages/TrainTheTrainerPage'));
const PTEForGermanyPage = lazy(() => import('./pages/PTEForGermanyPage'));
const PTEForSingaporePage = lazy(() => import('./pages/PTEForSingaporePage'));
const PTEForIrelandPage = lazy(() => import('./pages/PTEForIrelandPage'));
const PTEForAustraliaPage = lazy(() => import('./pages/PTEForAustraliaPage'));
const PTEForNewZealandPage = lazy(() => import('./pages/PTEForNewZealandPage'));
const PTEForUSAPage = lazy(() => import('./pages/PTEForUSAPage'));
const PTEForUKPage = lazy(() => import('./pages/PTEForUKPage'));
const PTEForCanadaPage = lazy(() => import('./pages/PTEForCanadaPage'));
const PTEAcademicUKVIExamPage = lazy(() => import('./pages/PTEAcademicUKVIExamPage'));
const PTECoreExamPage = lazy(() => import('./pages/PTECoreExamPage'));
const PTECoreScoreCalculatorPage = lazy(() => import('./pages/PTECoreScoreCalculatorPage'));
const PTECoreSpeakingPracticePage = lazy(() => import('./pages/PTECoreSpeakingPracticePage'));
const PTECoreWritingPracticePage = lazy(() => import('./pages/PTECoreWritingPracticePage'));
const PTECoreReadingPracticePage = lazy(() => import('./pages/PTECoreReadingPracticePage'));
const PTECoreListeningPracticePage = lazy(() => import('./pages/PTECoreListeningPracticePage'));
const PTESpeakingPracticePage = lazy(() => import('./pages/PTESpeakingPracticePage'));
const BlogPage = lazy(() => import('./blog/BlogPage'));
const BlogDetailPage = lazy(() => import('./blog/BlogDetailPage'));
const PTEWritingPracticePage = lazy(() => import('./pages/PTEWritingPracticePage'));
const PTEReadingPracticePage = lazy(() => import('./pages/PTEReadingPracticePage'));
const PTEListeningPracticePage = lazy(() => import('./pages/PTEListeningPracticePage'));
const PTEScoreCalculatorPage = lazy(() => import('./pages/PTEScoreCalculatorPage'));
const MockTestsPage = lazy(() => import('./pages/MockTestsPage'));
const PTEOnlineCoursePage = lazy(() => import('./pages/PTEOnlineCoursePage'));
const PTEMaterialPage = lazy(() => import('./pages/PTEMaterialPage'));
const PTEAcceptancePage = lazy(() => import('./pages/PTEAcceptancePage'));
const OnTestDayPage = lazy(() => import('./pages/OnTestDayPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const AccountRestrictedPage = lazy(() => import('./pages/AccountRestrictedPage'));
const DisclaimerPage = lazy(() => import('./pages/DisclaimerPage'));

// Fetch only the matched portal route's JavaScript while its session is checked.
// Rendering and student data requests still wait for ProtectedRoute.
function lazyPortalPage(load) {
  let pending;
  const preload = () => pending ??= load().catch(error => {
    pending = undefined;
    throw error;
  });
  return Object.assign(lazy(preload), { preload });
}

const PTEDashboard = lazyPortalPage(() => import('../../PTEDashboard/PTEDashboardRouter'));
const PTEAnalyticsPage = lazyPortalPage(() => import('../../PTEDashboard/PTEAnalyticsRouter'));
const PTEQuestionWeightagePage = lazyPortalPage(() => import('../../PTEDashboard/PTEAcademic/weightage/AcademicQuestionWeightagePage'));
const PTEPracticeHistoryPage = lazyPortalPage(() => import('../../PTEDashboard/PTEAcademic/history/AcademicPracticeHistoryPage'));
const PTEStrategyVideosPage = lazyPortalPage(() => import('../../PTEDashboard/PTEStrategyVideosRouter'));
const PTEVocabBankPage = lazyPortalPage(() => import('../../PTEDashboard/PTEVocabBankRouter'));
const PTEStudyToolsPage = lazyPortalPage(() => import('../../PTEDashboard/PTEStudyToolsRouter'));
const PTECoreDashboardPage = lazyPortalPage(() => import('../../PTEDashboard/PTECore/home/CoreDashboardPage'));
const PTECoreAnalyticsPage = lazyPortalPage(() => import('../../PTEDashboard/PTECore/analytics/CoreAnalyticsPage'));
const PTECoreExamPatternPage = lazyPortalPage(() => import('../../PTEDashboard/PTECore/exam-pattern/CoreExamPatternPage'));
const PTECoreStrategyVideosPage = lazyPortalPage(() => import('../../PTEDashboard/PTECore/videos/CoreStrategyVideosPage'));
const PTECoreVocabBankPage = lazyPortalPage(() => import('../../PTEDashboard/PTECore/vocab/CoreVocabBankPage'));
const PTECoreStudyToolsPage = lazyPortalPage(() => import('../../PTEDashboard/PTECore/study-tools/CoreStudyToolsPage'));
const PTEPracticePage = lazyPortalPage(() => import('../../PTEDashboard/PTEPracticeWorkspaceRouter'));
const PTEQuestionSearchPage = lazyPortalPage(() => import('../../PTEDashboard/shared/search/QuestionSearchPage'));
const PortalProfilePage = lazyPortalPage(() => import('../../PTEDashboard/shared/profile/PortalProfilePage'));
const PortalBuySubscriptionPage = lazyPortalPage(() => import('../../PTEDashboard/shared/subscription/PortalBuySubscriptionPage'));
const PortalCompatibilityPage = lazyPortalPage(() => import('../../PTEDashboard/shared/compatibility/PortalCompatibilityPage'));
const PortalHelpDeskPage = lazyPortalPage(() => import('../../PTEDashboard/shared/contact/PortalHelpDeskPage'));
const PortalMockAiFeedbackPage = lazyPortalPage(() => import('../../PTEDashboard/mock-tests/PortalMockAiFeedbackPage'));
const PortalMockAnalyticsPage = lazyPortalPage(() => import('../../PTEDashboard/mock-tests/analytics/PortalMockAnalyticsPage'));
const PortalMockResultPage = lazyPortalPage(() => import('../../PTEDashboard/mock-tests/view-score/PortalMockResultPage'));
const PortalMockTestsPage = lazyPortalPage(() => import('../../PTEDashboard/mock-tests/PortalMockTestsPage'));
const PortalScoreFeedbackPage = lazyPortalPage(() => import('../../PTEDashboard/shared/score-feedback/PortalScoreFeedbackPage'));
const PortalScoreHistoryPage = lazyPortalPage(() => import('../../PTEDashboard/mock-tests/score-history/PortalScoreHistoryPage'));
const PortalSectionPracticeHistoryPage = lazyPortalPage(() => import('../../PTEDashboard/shared/history/SectionPracticeHistoryPage'));
const ApexPanel = lazy(() => import('../../ApexPanel/ApexPanel'));

function AppContent() {
  const location = useLocation();
  const publicPagePath = getPublicPagePath(location.pathname);
  const landingPagePath = getLandingPagePath(location.pathname);
  const managedPagePath = getManagedPuckPagePath(location.pathname);
  const seoPath = getPublicCmsPagePath(location.pathname);
  const isApexPanel = isApexPanelPath(location.pathname);
  const headPath = isApexPanel ? APEX_PANEL_PATH : seoPath;
  useEffect(() => {
    if (document.head.dataset.pageSeoPath !== (headPath || '')) {
      applyPageHead(headPath, undefined, Boolean(managedPagePath));
    }
  }, [headPath, managedPagePath]);
  const embedded = window.self !== window.top;
  const previewParams = new URLSearchParams(location.search);
  const auditPreview = Boolean(seoPath) && embedded && previewParams.has(SEO_PREVIEW_PARAM);
  const basePagePreview = Boolean(publicPagePath) && embedded && previewParams.has(PUCK_BASE_PREVIEW_PARAM);
  const isAuthPage = isAuthRoutePath(location.pathname);
  const isLegalPage = [
    '/disclaimer', 
    '/v1/disclaimer', 
    '/terms-conditions', 
    '/terms', 
    '/privacy-policy', 
    '/privacy', 
    '/refund-policy', 
    '/refund-cancellation'
  ].includes(location.pathname);
  const isDashboard =
    location.pathname.startsWith('/dashboard') ||
    location.pathname.startsWith('/v1/dashboard') ||
    location.pathname.startsWith('/v1/core') ||
    location.pathname.startsWith('/core-dashboard') ||
    location.pathname.startsWith('/core-analytics') ||
    location.pathname.startsWith('/v1/analytics') ||
    location.pathname.startsWith('/analytics') ||
    location.pathname.startsWith('/v1/question-weightage') ||
    location.pathname.startsWith('/question-weightage') ||
    location.pathname.startsWith('/v1/exam-pattern') ||
    location.pathname.startsWith('/exam-pattern') ||
    location.pathname.startsWith('/core-exam-pattern') ||
    location.pathname.startsWith('/v1/practice-history') ||
    location.pathname.startsWith('/practice-history') ||
    location.pathname.startsWith('/v1/section-practice-history') ||
    location.pathname.startsWith('/section-practice-history') ||
    location.pathname.startsWith('/v1/youtube-videos') ||
    location.pathname.startsWith('/youtube-videos') ||
    location.pathname.startsWith('/core-youtube-videos') ||
    location.pathname.startsWith('/v1/vocab-bank') ||
    location.pathname.startsWith('/vocab-bank') ||
    location.pathname.startsWith('/core-vocab-bank') ||
    location.pathname.startsWith('/v1/grammar') ||
    location.pathname.startsWith('/grammar') ||
    location.pathname.startsWith('/core-grammar') ||
    location.pathname.startsWith('/v1/prediction') ||
    location.pathname.startsWith('/prediction') ||
    location.pathname.startsWith('/core-prediction') ||
    location.pathname.startsWith('/v1/templates') ||
    location.pathname.startsWith('/templates') ||
    location.pathname.startsWith('/core-templates') ||
    location.pathname.startsWith('/v1/profile') ||
    location.pathname.startsWith('/profile') ||
    location.pathname.includes('buy-subscription') ||
    location.pathname.includes('buy/subscription') ||
    location.pathname.startsWith('/v1/contact') ||
    location.pathname.startsWith('/v1/help-desk') ||
    location.pathname.startsWith('/v1/compatibility') ||
    location.pathname.startsWith('/v1/score-feedback') ||
    location.pathname.startsWith('/v1/mock-test') ||
    location.pathname.startsWith('/v1/practice') ||
    location.pathname.startsWith('/v1/search') ||
    location.pathname.startsWith('/pte-dashboard') ||
    isApexPanel;
  const hideChrome = basePagePreview || isAuthPage || isLegalPage || location.pathname === ACCOUNT_RESTRICTED_PATH || (isDashboard && !landingPagePath);
  const allowEventPreview = ['/', '/dashboard', '/v1/core/dashboard'].includes(location.pathname);
  useEventRoutePreview(allowEventPreview ? previewParams.get(EVENT_THEME_PREVIEW_PARAM) : null);

  return (
    <div
      data-event-public={hideChrome ? undefined : ''}
      data-event-auth={isAuthPage ? '' : undefined}
      data-event-student={hideChrome && isDashboard && !isApexPanel ? '' : undefined}
      className={`${basePagePreview ? '' : 'min-h-screen '}bg-white font-sans text-slate-800 antialiased selection:bg-cyan-500 selection:text-white relative flex flex-col justify-between`}
    >
      <ScrollRestoration />
      
      {/* Top Navbar (hidden on dedicated auth and minimal legal pages) */}
      {!hideChrome && <Navbar />}

      {!hideChrome && !auditPreview && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-8 pt-4 empty:hidden">
          <DashboardPromoSlot placement="dashboard-banner" />
        </div>
      )}

      {/* Dynamic Route View */}
      <main className={basePagePreview ? 'flex-1 [&>.min-h-screen]:min-h-0' : 'flex-1'} inert={basePagePreview || undefined}>
        <RouteErrorBoundary navigationKey={location.key}>
          <Suspense fallback={basePagePreview ? null : <CyanBarsLoader fullScreen={hideChrome} />}>
            <Routes>
          <Route path={ACCOUNT_RESTRICTED_PATH} element={<AccountRestrictedPage />} />
          <Route path="/" element={<LandingPage />} />
          <Route path="/landing/:slug" element={<PublishedPageSections key={location.pathname} path={landingPagePath} standalone auditPreview={auditPreview} />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/book-exam" element={<BookExamPage />} />
          <Route path="/pte-voucher" element={<BookExamPage />} />
          <Route path="/mobile-app" element={<MobileAppPage />} />
          <Route path="/pte-practice-app" element={<MobileAppPage />} />
          <Route path="/pte-mobile-app" element={<MobileAppPage />} />
          <Route path="/business" element={<InstituteSoftwarePage />} />
          <Route path="/institute-software" element={<InstituteSoftwarePage />} />
          <Route path="/pte-for-businesses" element={<InstituteSoftwarePage />} />
          <Route path="/about-pte" element={<AboutPTEPage />} />
          <Route path="/pte-academic" element={<AboutPTEPage />} />
          <Route path="/about-us" element={<AboutUsPage />} />
          <Route path="/about" element={<AboutUsPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/webinars" element={<EventsPage />} />
          <Route path="/pte-jobs" element={<PTEJobsPage />} />
          <Route path="/jobs" element={<PTEJobsPage />} />
          <Route path="/train-the-trainer" element={<TrainTheTrainerPage />} />
          <Route path="/train-trainer" element={<TrainTheTrainerPage />} />
          <Route path="/pte-for-germany" element={<PTEForGermanyPage />} />
          <Route path="/pte-germany" element={<PTEForGermanyPage />} />
          <Route path="/pte-for-singapore" element={<PTEForSingaporePage />} />
          <Route path="/pte-singapore" element={<PTEForSingaporePage />} />
          <Route path="/pte-for-ireland" element={<PTEForIrelandPage />} />
          <Route path="/pte-ireland" element={<PTEForIrelandPage />} />
          <Route path="/pte-for-australia" element={<PTEForAustraliaPage />} />
          <Route path="/pte-australia" element={<PTEForAustraliaPage />} />
          <Route path="/pte-for-new-zealand" element={<PTEForNewZealandPage />} />
          <Route path="/pte-new-zealand" element={<PTEForNewZealandPage />} />
          <Route path="/pte-for-usa" element={<PTEForUSAPage />} />
          <Route path="/pte-usa" element={<PTEForUSAPage />} />
          <Route path="/pte-for-uk" element={<PTEForUKPage />} />
          <Route path="/pte-uk" element={<PTEForUKPage />} />
          <Route path="/pte-for-canada" element={<PTEForCanadaPage />} />
          <Route path="/pte-canada" element={<PTEForCanadaPage />} />
          <Route path="/pte-academic-ukvi-exam" element={<PTEAcademicUKVIExamPage />} />
          <Route path="/pte-academic-ukvi" element={<PTEAcademicUKVIExamPage />} />
          <Route path="/pte-ukvi-exam" element={<PTEAcademicUKVIExamPage />} />
          <Route path="/pte-ukvi" element={<PTEAcademicUKVIExamPage />} />
          <Route path="/pte-academic-ukvi-exam-pattern" element={<Navigate to="/pte-speaking-practice" replace />} />
          <Route path="/pte-academic-exam-pattern" element={<Navigate to="/pte-speaking-practice" replace />} />
          <Route path="/pte-exam-pattern" element={<Navigate to="/pte-speaking-practice" replace />} />
          <Route path="/pte-speaking-practice" element={<PTESpeakingPracticePage />} />
          <Route path="/pte-writing-practice" element={<PTEWritingPracticePage />} />
          <Route path="/pte-reading-practice" element={<PTEReadingPracticePage />} />
          <Route path="/pte-listening-practice" element={<PTEListeningPracticePage />} />
          <Route path="/pte-practice" element={<PTESpeakingPracticePage />} />
          <Route path="/pte-online-course" element={<PTEOnlineCoursePage />} />
          <Route path="/pte-online-coaching" element={<PTEOnlineCoursePage />} />
          <Route path="/online-course" element={<PTEOnlineCoursePage />} />
          <Route path="/online-coaching" element={<PTEOnlineCoursePage />} />
          <Route path="/pte-material" element={<PTEMaterialPage />} />
          <Route path="/pte-core" element={<PTECoreExamPage />} />
          <Route path="/pte-core-exam" element={<PTECoreExamPage />} />
          <Route path="/pte-core-mock-test" element={<MockTestsPage variant="core" />} />
          <Route path="/pte-core-mock-tests" element={<MockTestsPage variant="core" />} />
          <Route path="/pte-core-score-calculator" element={<PTECoreScoreCalculatorPage />} />
          <Route path="/clb-score-calculator" element={<PTECoreScoreCalculatorPage />} />
          <Route path="/pte-core-exam-pattern" element={<Navigate to="/pte-core-speaking-practice" replace />} />
          <Route path="/pte-core-speaking-practice" element={<PTECoreSpeakingPracticePage />} />
          <Route path="/pte-core-writing-practice" element={<PTECoreWritingPracticePage />} />
          <Route path="/pte-core-reading-practice" element={<PTECoreReadingPracticePage />} />
          <Route path="/pte-core-listening-practice" element={<PTECoreListeningPracticePage />} />
          <Route path="/blog" element={<BlogPage />} />
          <Route path="/blogs" element={<Navigate to="/blog" replace />} />
          <Route path="/blog/:slug" element={<BlogDetailPage auditPreview={auditPreview} />} />
          <Route path="/pte-core-listening-practice" element={<PTECoreListeningPracticePage />} />
          <Route path="/best-pte-practice-preparation-material" element={<PTEMaterialPage />} />
          <Route path="/pte-preparation-material" element={<PTEMaterialPage />} />
          <Route path="/pte-practice-material" element={<PTEMaterialPage />} />
          <Route path="/pte-acceptance" element={<PTEAcceptancePage />} />
          <Route path="/who-accepts-pte" element={<PTEAcceptancePage />} />
          <Route path="/pte-test-centres" element={<PTEAcceptancePage />} />
          <Route path="/pte-acceptance-countries" element={<PTEAcceptancePage />} />
          <Route path="/on-test-day" element={<OnTestDayPage />} />
          <Route path="/pte-on-test-day" element={<OnTestDayPage />} />
          <Route path="/test-day-guide" element={<OnTestDayPage />} />
          <Route path="/pte-score-calculator" element={<PTEScoreCalculatorPage />} />
          <Route path="/pte-academic-ukvi-score-calculator" element={<PTEScoreCalculatorPage />} />
          <Route path="/pte-academic-score-calculator" element={<PTEScoreCalculatorPage />} />
          <Route path="/score-calculator" element={<PTEScoreCalculatorPage />} />
          <Route 
            path="/dashboard" 
            element={
              <ProtectedRoute>
                <PTEDashboard />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/pte-dashboard" 
            element={
              <ProtectedRoute>
                <PTEDashboard />
              </ProtectedRoute>
            } 
          />
          <Route
            path="/v1/dashboard"
            element={
              <ProtectedRoute>
                <PTEDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/analytics"
            element={
              <ProtectedRoute>
                <PTEAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analytics"
            element={
              <ProtectedRoute>
                <PTEAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/question-weightage"
            element={
              <ProtectedRoute>
                <PTEQuestionWeightagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/question-weightage"
            element={
              <ProtectedRoute>
                <PTEQuestionWeightagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/exam-pattern"
            element={
              <ProtectedRoute>
                <PTECoreExamPatternPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/exam-pattern"
            element={
              <ProtectedRoute>
                <PTECoreExamPatternPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/exam-pattern"
            element={
              <ProtectedRoute>
                <PTECoreExamPatternPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-exam-pattern"
            element={
              <ProtectedRoute>
                <PTECoreExamPatternPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/practice-history"
            element={
              <ProtectedRoute>
                <PTEPracticeHistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/practice-history"
            element={
              <ProtectedRoute>
                <PTEPracticeHistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/practice-history"
            element={
              <ProtectedRoute>
                <PTEPracticeHistoryPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/section-practice-history"
            element={
              <ProtectedRoute>
                <PortalSectionPracticeHistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/section-practice-history"
            element={
              <ProtectedRoute>
                <PortalSectionPracticeHistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/section-practice-history"
            element={
              <ProtectedRoute>
                <PortalSectionPracticeHistoryPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/youtube-videos"
            element={<Navigate to="/v1/youtube-videos/1" replace />}
          />
          <Route
            path="/v1/youtube-videos/:page"
            element={
              <ProtectedRoute>
                <PTEStrategyVideosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/youtube-videos"
            element={<Navigate to="/v1/youtube-videos/1" replace />}
          />
          <Route
            path="/youtube-videos/:page"
            element={
              <ProtectedRoute>
                <PTEStrategyVideosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/youtube-videos"
            element={
              <ProtectedRoute>
                <PTECoreStrategyVideosPage syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/youtube-videos/:page"
            element={
              <ProtectedRoute>
                <PTECoreStrategyVideosPage syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-youtube-videos"
            element={
              <ProtectedRoute>
                <PTECoreStrategyVideosPage syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/vocab-bank"
            element={
              <ProtectedRoute>
                <PTEVocabBankPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vocab-bank"
            element={
              <ProtectedRoute>
                <PTEVocabBankPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/vocab-bank"
            element={
              <ProtectedRoute>
                <PTECoreVocabBankPage syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-vocab-bank"
            element={
              <ProtectedRoute>
                <PTECoreVocabBankPage syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/grammar"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="grammar" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grammar"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="grammar" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/prediction"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="predictions" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/predictions"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="predictions" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/prediction"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="predictions" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/predictions"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="predictions" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/prediction"
            element={
              <ProtectedRoute>
                <PTECoreStudyToolsPage initialTab="predictions" syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/predictions"
            element={
              <ProtectedRoute>
                <PTECoreStudyToolsPage initialTab="predictions" syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-prediction"
            element={
              <ProtectedRoute>
                <PTECoreStudyToolsPage initialTab="predictions" syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/templates"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="templates" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/templates"
            element={
              <ProtectedRoute>
                <PTEStudyToolsPage initialTab="templates" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/templates"
            element={
              <ProtectedRoute>
                <PTECoreStudyToolsPage initialTab="templates" syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-templates"
            element={
              <ProtectedRoute>
                <PTECoreStudyToolsPage initialTab="templates" syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/grammar"
            element={
              <ProtectedRoute>
                <PTECoreStudyToolsPage initialTab="grammar" syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-grammar"
            element={
              <ProtectedRoute>
                <PTECoreStudyToolsPage initialTab="grammar" syncPortalMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/profile"
            element={<Navigate to="/v1/profile/my-profile" replace />}
          />
          <Route
            path="/v1/profile/:section"
            element={
              <ProtectedRoute>
                <PortalProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={<Navigate to="/v1/profile/my-profile" replace />}
          />
          <Route
            path="/profile/:section"
            element={
              <ProtectedRoute>
                <PortalProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/buy-subscription"
            element={
              <ProtectedRoute>
                <PortalBuySubscriptionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/buy/subscription"
            element={
              <ProtectedRoute>
                <PortalBuySubscriptionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/buy-subscription"
            element={
              <ProtectedRoute>
                <PortalBuySubscriptionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/buy-subscription"
            element={
              <ProtectedRoute>
                <PortalBuySubscriptionPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/buy/subscription"
            element={
              <ProtectedRoute>
                <PortalBuySubscriptionPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/contact"
            element={
              <ProtectedRoute>
                <PortalHelpDeskPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/help-desk"
            element={
              <ProtectedRoute>
                <PortalHelpDeskPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/contact"
            element={
              <ProtectedRoute>
                <PortalHelpDeskPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/help-desk"
            element={
              <ProtectedRoute>
                <PortalHelpDeskPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/compatibility"
            element={
              <ProtectedRoute>
                <PortalCompatibilityPage track="academic" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/compatibility"
            element={
              <ProtectedRoute>
                <PortalCompatibilityPage track="core" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/score-feedback"
            element={
              <ProtectedRoute>
                <PortalScoreFeedbackPage track="academic" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/score-feedback"
            element={
              <ProtectedRoute>
                <PortalScoreFeedbackPage track="core" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-list"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage initialMode="full" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-list/sectional-mock-test"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage initialMode="sectional" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-list/timed-section-mock-test/timed-section-mock-test-list"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage initialMode="timed" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-result-list"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage initialTopTab="scores" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-result-list/view-score/:attemptId"
            element={
              <ProtectedRoute>
                <PortalMockResultPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-result-list/view-score"
            element={
              <ProtectedRoute>
                <PortalMockResultPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-result-list/full-test-analytics/:attemptId"
            element={
              <ProtectedRoute>
                <PortalMockAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-result-list/full-test-analytics"
            element={
              <ProtectedRoute>
                <PortalMockAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-result-list/ai-feedback/:attemptId"
            element={
              <ProtectedRoute>
                <PortalMockAiFeedbackPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/mock-test-result-list/ai-feedback"
            element={
              <ProtectedRoute>
                <PortalMockAiFeedbackPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-test/score-history"
            element={
              <ProtectedRoute>
                <PortalScoreHistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/mock-tests"
            element={<Navigate to="/v1/mock-test/mock-test-list" replace />}
          />
          <Route
            path="/v1/core/mock-test/mock-test-list"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage syncCoreMode initialMode="full" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-list/sectional-mock-test"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage syncCoreMode initialMode="sectional" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-list/timed-section-mock-test/timed-section-mock-test-list"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage syncCoreMode initialMode="timed" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-result-list"
            element={
              <ProtectedRoute>
                <PortalMockTestsPage syncCoreMode initialTopTab="scores" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-result-list/view-score/:attemptId"
            element={
              <ProtectedRoute>
                <PortalMockResultPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-result-list/view-score"
            element={
              <ProtectedRoute>
                <PortalMockResultPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-result-list/full-test-analytics/:attemptId"
            element={
              <ProtectedRoute>
                <PortalMockAnalyticsPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-result-list/full-test-analytics"
            element={
              <ProtectedRoute>
                <PortalMockAnalyticsPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-result-list/ai-feedback/:attemptId"
            element={
              <ProtectedRoute>
                <PortalMockAiFeedbackPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/mock-test-result-list/ai-feedback"
            element={
              <ProtectedRoute>
                <PortalMockAiFeedbackPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-test/score-history"
            element={
              <ProtectedRoute>
                <PortalScoreHistoryPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/mock-tests"
            element={<Navigate to="/v1/core/mock-test/mock-test-list" replace />}
          />
          <Route
            path="/v1/core/dashboard"
            element={
              <ProtectedRoute>
                <PTECoreDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-dashboard"
            element={
              <ProtectedRoute>
                <PTECoreDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/analytics"
            element={
              <ProtectedRoute>
                <PTECoreAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/core-analytics"
            element={
              <ProtectedRoute>
                <PTECoreAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/practice/:skill/:taskSlug"
            element={
              <ProtectedRoute>
                <PTEPracticePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/practice/:skill"
            element={
              <ProtectedRoute>
                <PTEPracticePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/practice/:skill/:taskSlug"
            element={
              <ProtectedRoute>
                <PTEPracticePage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/practice/:skill"
            element={
              <ProtectedRoute>
                <PTEPracticePage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/search"
            element={
              <ProtectedRoute>
                <PTEQuestionSearchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/v1/core/search"
            element={
              <ProtectedRoute>
                <PTEQuestionSearchPage syncCoreMode />
              </ProtectedRoute>
            }
          />
          <Route
            path={APEX_PANEL_PATH}
            element={
              <ApexPanelRoute>
                <ApexPanel />
              </ApexPanelRoute>
            }
          />
          <Route path="/mock-tests" element={<MockTestsPage />} />
          <Route path="/pte-mock-test" element={<MockTestsPage />} />
          <Route path="/free-mock-test" element={<MockTestsPage />} />
          <Route path="/pte-academic-ukvi-mock-test" element={<MockTestsPage />} />
          <Route path="/pte-academic-mock-test" element={<MockTestsPage />} />
          <Route path="/pte-ukvi-mock-test" element={<MockTestsPage />} />
          <Route path="/pte-full-mock-test" element={<MockTestsPage />} />
          <Route path="/pte-sectional-mock-test" element={<MockTestsPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/contact-us" element={<ContactPage />} />
          <Route path="/disclaimer" element={<DisclaimerPage pageType="disclaimer" />} />
          <Route path="/v1/disclaimer" element={<DisclaimerPage pageType="disclaimer" />} />
          <Route path="/terms-conditions" element={<DisclaimerPage pageType="terms" />} />
          <Route path="/terms" element={<DisclaimerPage pageType="terms" />} />
          <Route path="/privacy-policy" element={<DisclaimerPage pageType="privacy" />} />
          <Route path="/privacy" element={<DisclaimerPage pageType="privacy" />} />
          <Route path="/refund-policy" element={<DisclaimerPage pageType="refund" />} />
          <Route path="/refund-cancellation" element={<DisclaimerPage pageType="refund" />} />
          <Route
            path="/login"
            element={
              <GuestOnlyRoute>
                <AuthPage initialMode="signin" />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/signin"
            element={
              <GuestOnlyRoute>
                <AuthPage initialMode="signin" />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <GuestOnlyRoute>
                <AuthPage initialMode="signup" />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnlyRoute>
                <AuthPage initialMode="signup" />
              </GuestOnlyRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          {publicPagePath && !basePagePreview && <PublishedPageSections key={publicPagePath} path={publicPagePath} auditPreview={auditPreview} />}
        </RouteErrorBoundary>
      </main>

      {/* Comprehensive Site Footer (hidden on dedicated auth and minimal legal pages) */}
      {!hideChrome && <Footer />}

      {!hideChrome && seoPath && !embedded && !auditPreview && <PublicSupportChat />}

      {/* Targeted Promotional Popup Modals & Floating Cards */}
      {!auditPreview && !basePagePreview && <PromoOverlayRenderer />}

    </div>
  );
}

export default function App({ initialTheme }) {
  const user = useStoredAuthUser();
  useEffect(() => {
    restoreOrVerifySession();
    return monitorAuthSession();
  }, []);
  useEffect(() => {
    if (!user?.id || user.audioPrivacy !== null) return;
    const { audioPrivacy } = readBrowserProfilePreferences(user);
    if (typeof audioPrivacy !== 'boolean') return;
    const request = new AbortController();
    saveCommunityResponsePrivacy(audioPrivacy, { initializeOnly: true, signal: request.signal }).catch(() => {});
    return () => request.abort();
  }, [user]);

  return (
    <BrowserRouter>
      <PromotionsProvider>
        <ThemeProvider initialTheme={initialTheme}>
          <NotificationProvider>
            <PortalProvider>
              <AppContent />
            </PortalProvider>
          </NotificationProvider>
        </ThemeProvider>
      </PromotionsProvider>
    </BrowserRouter>
  );
}
