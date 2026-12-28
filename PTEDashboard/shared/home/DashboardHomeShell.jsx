import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Copy, X } from 'lucide-react';
import { isDashboardSubscriptionActive } from '../../../backend/shared/dashboardSubscription';
import PTEDashboardHeader from '../PTEDashboardHeader';
import { fetchRealtimeAnalytics } from '../analytics/realtimeAnalyticsApi';
import useStudentLiveData from '../analytics/useStudentLiveData';
import PortalDialog from '../PortalDialog';
import { DashboardVideoPlayer, useDashboardContent } from '../videos/DashboardVideos';
import DashboardHomeMain from './DashboardHomeMain';
import DashboardHomeRightRail from './DashboardHomeRightRail';
import { readDashboardPreferences, readDashboardReferrals, readDashboardSubscription } from './dashboardHomeApi';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DashboardCountUp } from './DashboardMetric';
import './dashboardHome.css';

const HOME_TIMEOUT_MS = 25_000;

export default function DashboardHomeShell({ track, data }) {
  const isCoreMode = track === 'core';
  const buyPath = isCoreMode ? '/v1/core/buy-subscription' : '/v1/buy-subscription';
  const [expiryDismissed, setExpiryDismissed] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState(null);
  const [showReferModal, setShowReferModal] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);
  const [homeTimeframe, setHomeTimeframe] = useState('All');
  const [savedPreferences, setSavedPreferences] = useState(null);
  const load = useCallback((signal) => fetchRealtimeAnalytics({ track, homeTimeframe, includeDailyPractice: true, signal }), [track, homeTimeframe]);
  const loadPreferences = useCallback((signal) => readDashboardPreferences(track, signal), [track]);
  const { data: realtime, pending, error, refresh } = useStudentLiveData(load, { timeoutMs: HOME_TIMEOUT_MS });
  const { data: preferences, pending: preferencesPending } = useStudentLiveData(loadPreferences, { refreshMs: 0, timeoutMs: HOME_TIMEOUT_MS });
  const { data: content, pending: contentPending, error: contentError, refresh: refreshContent } = useDashboardContent(track);
  const { data: membership, pending: subscriptionPending } = useStudentLiveData(readDashboardSubscription, { refreshMs: 0, timeoutMs: HOME_TIMEOUT_MS });
  const { data: referral, pending: referralPending } = useStudentLiveData(readDashboardReferrals, { refreshMs: 0, timeoutMs: HOME_TIMEOUT_MS });
  const subscription = membership?.subscription;
  const staffAccess = membership?.staffAccess === true;
  const now = Date.now();
  const paid = isDashboardSubscriptionActive(subscription, now);
  const studyPlanAccess = subscription === undefined && !staffAccess ? undefined : staffAccess || paid;
  const plan = staffAccess ? 'Staff' : membership ? (paid ? 'Premium' : 'Free') : null;
  const expiresInDays = paid && !staffAccess ? Math.ceil((Date.parse(subscription.expiresAt) - now) / 86_400_000) : 0;
  const showExpiryToast = !expiryDismissed && expiresInDays > 0 && expiresInDays <= 3;
  const referralUrl = referral?.referralCode ? `${window.location.origin}/signup?${new URLSearchParams({ ref: referral.referralCode })}` : '';
  const activeVideo = content?.videos?.find(({ id }) => id === activeVideoId);

  async function copyReferral() {
    if (!referralUrl) {
      setShowReferModal(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(referralUrl);
      setReferralCopied(true);
    } catch {
      setShowReferModal(true);
    }
  }

  return <div data-event-student-home className="student-home flex min-h-screen flex-col font-sans text-slate-800">
    <PTEDashboardHeader onOpenReferModal={() => setShowReferModal(true)}
      homeAccount={{ plan, subscriptionPending, referralPoints: referral?.pointsBalance, referralPending }} />

    <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,2.15fr)_minmax(20rem,1fr)] xl:gap-6">
        <DashboardHomeMain track={track} data={data} realtime={realtime} pending={pending} error={error}
          timeframe={homeTimeframe} onTimeframeChange={setHomeTimeframe} onRefreshRealtime={refresh}
          content={content} contentPending={contentPending} contentError={contentError} onRefreshContent={refreshContent}
          onSelectVideo={(video) => setActiveVideoId(video.id)} />
        <DashboardHomeRightRail track={track} data={data} realtime={realtime} pending={pending} content={content} contentPending={contentPending} contentError={contentError}
          preferences={savedPreferences ?? preferences} preferencesPending={preferencesPending && !savedPreferences}
          onSavePreferences={(value) => { setSavedPreferences(value); refresh(); }}
          studyPlanAccess={studyPlanAccess} subscriptionPending={subscriptionPending} referralPending={referralPending} referralUrl={referralUrl}
          copied={referralCopied} onShare={copyReferral} onSelectVideo={(video) => setActiveVideoId(video.id)} buyPath={buyPath} />
      </div>
    </main>

    <footer data-event-footer className="home-muted mt-6 border-t border-(--home-edge) bg-(--home-surface) px-5 py-6 text-xs">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/" className="text-xl font-black tracking-tighter">ninety<span className="text-theme-primary">pte</span></Link>
          <span>© {new Date().getFullYear()} NinetyPTE Education</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-medium [&_a:hover]:text-(--home-accent-ink)">
          <Link to={isCoreMode ? '/v1/core/contact' : '/v1/contact'}>Contact</Link>
          <Link to="/disclaimer">Disclaimer</Link>
          <Link to="/refund-policy">Refund &amp; Cancellation Policy</Link>
          <Link to="/privacy-policy">Privacy Policy</Link>
          <Link to="/terms-conditions">Terms &amp; Conditions</Link>
        </div>
      </div>
    </footer>

    {showExpiryToast && <div role="status" className="home-panel fixed right-4 bottom-4 left-4 z-40 flex items-center gap-3 p-3 shadow-xl sm:left-auto sm:max-w-md">
      <Clock aria-hidden="true" className="home-accent-ink size-5 shrink-0" />
      <p className="text-sm font-semibold">Premium expires in <DashboardCountUp value={expiresInDays} /> {expiresInDays === 1 ? 'day' : 'days'}.</p>
      <Link to={buyPath} className="home-button home-primary">Renew</Link>
      <button type="button" aria-label="Dismiss expiry reminder" onClick={() => setExpiryDismissed(true)} className="home-icon-button"><X className="size-4" /></button>
    </div>}

    {activeVideo && <DashboardVideoPlayer key={activeVideo.id} video={activeVideo} onClose={() => setActiveVideoId(null)} />}
    {showReferModal && <PortalDialog title="Refer & Earn" onClose={() => setShowReferModal(false)}>
      <div className="space-y-3 p-5">
        {referralPending ? <div role="status" aria-label="Loading referral details" className="space-y-3"><Shimmer className="h-4 w-32" /><Shimmer className="h-11 w-full" /></div>
          : referralUrl ? <>
            <p className="home-muted text-sm">Referral balance <strong className="home-accent-ink ml-1"><DashboardCountUp value={Number(referral.pointsBalance)} /> points</strong></p>
            <label className="block text-sm font-semibold">Your referral link
              <input readOnly value={referralUrl} onFocus={(event) => event.currentTarget.select()} className="home-tile mt-1 block min-h-11 w-full rounded-lg px-3 text-sm" />
            </label>
            <button type="button" className="home-button home-primary" onClick={copyReferral}><Copy aria-hidden="true" className="size-4" />{referralCopied ? 'Copied' : 'Copy link'}</button>
          </> : <p className="home-muted text-sm">Your referral details are unavailable right now.</p>}
      </div>
    </PortalDialog>}
  </div>;
}
