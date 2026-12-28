import { AtSign, Briefcase, Camera, Check, ChevronRight, Clapperboard, Gift, Link2, MessageCircle, Send, UserPlus, Users } from 'lucide-react';
import { DASHBOARD_SOCIALS } from '../../../backend/shared/dashboardContent.js';
import { DashboardPromoSlot } from '../../../frontend/src/promotions';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { PitchAnalyzerCard } from './PitchAnalyzerCard';
import { SpeechListeningTestCard } from './RealtimeAudioDiagnostics';
import DashboardHomeSettings from './DashboardHomeSettings';
import DashboardPracticeCalendar from './DashboardPracticeCalendar';
import { DashboardVideoSkeleton, VideoCover } from '../videos/DashboardVideos';

const REFERRAL_STEPS = [
  { Icon: Link2, title: 'Share your link', detail: 'Send your personal referral link.', tone: 'brand' },
  { Icon: UserPlus, title: 'Invite a friend', detail: 'Your friend can use the link to sign up.', tone: 'green' },
  { Icon: Gift, title: 'Track your points', detail: 'View your referral balance.', tone: 'secondary' },
];
const SOCIAL_ICONS = { youtube: Clapperboard, instagram: Camera, whatsapp: MessageCircle, linkedin: Briefcase, x: AtSign, facebook: Users };

export default function DashboardHomeRightRail({ track, data, realtime, pending, content, contentPending, contentError, preferences, preferencesPending,
  onSavePreferences, studyPlanAccess, subscriptionPending, referralPending, referralUrl, copied, onShare, onSelectVideo, buyPath }) {
  const videos = content?.videos || [];
  const featured = videos.find((video) => video.featured) ?? videos[0];
  const social = Object.entries(DASHBOARD_SOCIALS).filter(([key]) => content?.social?.[key]);
  const spotlight = featured ? <button type="button" className="group block w-full cursor-pointer text-left" aria-label={`Play ${featured.title}`} onClick={() => onSelectVideo(featured)}>
    <VideoCover key={`${featured.url}:${featured.thumbnailUrl ?? ''}`} video={featured} featured />
  </button> : contentPending ? <DashboardVideoSkeleton featured /> : (
    <section aria-label="Featured video" className="home-panel grid aspect-[2.35] min-h-40 w-full place-items-center rounded-xl p-4 text-center">
      <div className="space-y-2">
        <span className="home-colored-well mx-auto grid size-10 place-items-center rounded-xl"><Clapperboard aria-hidden="true" className="size-5" /></span>
        <h2 className="text-sm font-bold">Featured Video</h2>
        <p className="home-muted text-xs">{contentError ? 'Video guides could not be loaded.' : 'No featured video yet.'}</p>
      </div>
    </section>
  );

  return <aside className="min-w-0 space-y-5">
    <DashboardPromoSlot placement="right-rail-card" />
    {spotlight}

    <DashboardHomeSettings track={track} preferences={preferences} pending={preferencesPending} onSave={onSavePreferences} />

    <section data-home-tone="peach" className="home-panel home-referral @container overflow-hidden p-4 sm:p-5">
      <div className="home-tone-ink mb-4 flex items-center gap-2.5">
        <Gift aria-hidden="true" className="size-5" /><h2 className="text-base font-bold sm:text-lg">Refer &amp; Earn</h2>
      </div>
      <div className="grid items-center gap-3 @min-[22rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ol className="home-referral-steps relative min-w-0 space-y-3.5">
          {REFERRAL_STEPS.map(({ Icon, title, detail, tone }) => <li key={title} data-home-tone={tone} className="relative flex items-center gap-3">
            <span className="home-colored-well grid size-9 shrink-0 place-items-center rounded-xl"><Icon aria-hidden="true" className="size-4" /></span>
            <span><span className="home-tone-ink block text-sm font-semibold">{title}</span><span className="home-muted block text-xs">{detail}</span></span>
          </li>)}
        </ol>
        <img src="/images/dashboard-referral-invitation.webp" alt="" width="440" height="440" loading="lazy" decoding="async"
          className="-my-5 hidden aspect-square w-full max-w-44 justify-self-center object-contain @min-[22rem]:block" />
      </div>
      <div className="mt-4 flex justify-end" aria-busy={referralPending}>
        {referralPending ? <Shimmer className="h-11 w-40 rounded-xl" />
          : <button type="button" onClick={onShare} className="home-button home-primary">
            {copied ? <Check aria-hidden="true" className="size-4" /> : <Link2 aria-hidden="true" className="size-4" />}
            {copied ? 'Referral link copied' : referralUrl ? 'Copy referral link' : 'View referral details'}
          </button>}
      </div>
    </section>

    <DashboardPracticeCalendar track={track} data={data} realtime={realtime} pending={pending} preferences={preferences}
      preferencesPending={preferencesPending} studyPlanAccess={studyPlanAccess} subscriptionPending={subscriptionPending} buyPath={buyPath} />
    <PitchAnalyzerCard />
    <SpeechListeningTestCard />

    {(contentPending || content?.communityUrl) && <section className="home-panel p-4 sm:p-5" aria-busy={contentPending}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold sm:text-lg">Telegram Community</h2>
        {contentPending ? <Shimmer className="h-11 w-36 rounded-xl" />
          : <a href={content.communityUrl} target="_blank" rel="noopener noreferrer" className="home-button home-primary">
            <Send aria-hidden="true" className="size-4" />Join Community<ChevronRight aria-hidden="true" className="size-4" />
          </a>}
      </div>
      <p className="home-muted mt-3 text-sm">{track === 'core' ? 'PTE Core' : 'PTE Academic'}</p>
    </section>}
    {(contentPending || social.length > 0) && <section className="home-panel p-4 sm:p-5" aria-busy={contentPending}>
      <h2 className="mb-3 text-base font-bold sm:text-lg">Stay Connected</h2>
      <div className="flex flex-wrap gap-2">
        {contentPending ? Array.from({ length: 4 }, (_, index) => <Shimmer key={index} className="size-11 rounded-xl" />)
          : social.map(([key, { label }]) => {
            const Icon = SOCIAL_ICONS[key];
            return <a key={key} data-home-network={key} href={content.social[key]} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="home-icon-button home-secondary">
              <Icon aria-hidden="true" className="home-tone-ink size-5" />
            </a>;
          })}
      </div>
    </section>}
  </aside>;
}
