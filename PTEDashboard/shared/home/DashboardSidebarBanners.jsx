import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, ImageOff, Tag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sidebarBannerDestination } from '../../../backend/shared/sidebarBanners.js';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DashboardPromoSlot, matchesPromoSchedule } from '../../../frontend/src/promotions';
import { matchesPromoDiscount, promotionDiscountLabel } from '../../../frontend/src/promotions/promoPresets';
import { promotionCheckoutUrl } from '../../../frontend/src/promotions/promotionCheckoutUrl';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { DashboardVideoPlayer, VideoCover } from '../videos/DashboardVideos';
import { readActiveSidebarBanners } from './dashboardHomeApi';

function BannerImage({ banner, cornerStyle }) {
  const [failed, setFailed] = useState(false);
  return <div className={`relative grid aspect-[2.75] w-full place-items-center overflow-hidden bg-slate-100 dark:bg-zinc-800 ${cornerStyle}`}>
    {failed ? <span className="flex items-center gap-2 px-3 text-sm font-semibold">
      <ImageOff aria-hidden="true" className="size-4 shrink-0" />Could not load {banner.title}
    </span> : <img className="absolute inset-0 size-full object-contain" src={banner.url} alt={banner.title}
      decoding="async" onError={() => setFailed(true)} />}
  </div>;
}

function SidebarPromotionCover({ banner, promotion, cornerStyle }) {
  const imageUrl = banner.url || (promotion.imageMode !== 'none' && sidebarBannerDestination(promotion.imageUrl)) || '';
  const coupon = promotion.discount?.code;
  const savings = promotionDiscountLabel(promotion.discount);
  const headline = [promotion.headlinePrefix, promotion.headlineHighlight, promotion.headlineSuffix].filter(Boolean).join(' ');
  const discountDetail = [headline.toLowerCase().includes(savings.toLowerCase()) ? '' : savings, coupon ? `Code ${coupon}` : ''].filter(Boolean).join(' · ');
  const fullImage = imageUrl && (banner.url || promotion.imageMode === 'full-banner-image');
  return <div className={`relative isolate flex aspect-[2.75] w-full items-center gap-3 overflow-hidden p-4 text-white ${cornerStyle}`}
    style={{ background: `linear-gradient(120deg, ${promotion.bgFrom}, ${promotion.bgTo})` }}>
    {fullImage ? <>
      <img src={imageUrl} alt={banner.title} className="absolute inset-0 size-full object-contain" decoding="async" />
      {savings && <span className="absolute left-2 bottom-2 rounded-md bg-slate-950/85 px-2 py-0.5 text-xs font-bold">{savings}</span>}
      {coupon && <span className="absolute right-2 bottom-2 rounded-md bg-slate-950/85 px-2 py-0.5 text-xs font-bold">Code {coupon}</span>}
    </> : <>
      {imageUrl ? <img src={imageUrl} alt="" decoding="async" className="h-full w-1/3 shrink-0 rounded-lg object-contain" /> :
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15"><Tag aria-hidden="true" className="size-5" /></span>}
      <div className="min-w-0 space-y-1">
        <p className="line-clamp-1 text-[10px] font-bold uppercase tracking-wide text-white/90">{promotion.eyebrow || banner.title}</p>
        <p className="line-clamp-2 text-sm font-extrabold leading-tight sm:text-base">
          {headline}
        </p>
        {discountDetail && <p className="line-clamp-1 text-xs font-bold text-white/90">{discountDetail}</p>}
      </div>
    </>}
  </div>;
}

export function SidebarBannerCover({ banner, promotion, onPlay, squareCorners = false }) {
  const cornerStyle = squareCorners ? '' : 'rounded-xl';
  if (banner.type === 'promotion' && promotion) return <SidebarPromotionCover banner={banner} promotion={promotion} cornerStyle={cornerStyle} />;
  if (banner.type === 'video') {
    return <button type="button" aria-label={`Play ${banner.title}`} onClick={() => onPlay(banner)}
      className={`group block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary ${cornerStyle}`}>
      <VideoCover key={`${banner.url}:${banner.thumbnailUrl}`} video={banner} banner squareCorners={squareCorners} />
    </button>;
  }
  return banner.url ? <BannerImage key={banner.url} banner={banner} cornerStyle={cornerStyle} /> :
    <div className={`flex aspect-[2.75] items-center justify-between gap-3 bg-theme-secondary p-4 font-bold text-theme-on-secondary ${cornerStyle}`}>
      <span className="line-clamp-2">{banner.title}</span>
      <ArrowUpRight aria-hidden="true" className="size-5 shrink-0" />
    </div>;
}

const bannerRotationMs = 6000;
const bannerSlideMs = 540;

export default function DashboardSidebarBanners({ track }) {
  const load = useCallback((signal) => readActiveSidebarBanners(track, signal), [track]);
  const { data, pending, error } = useStudentLiveData(load, { refreshMs: 60_000 });
  const [selectedId, setSelectedId] = useState(null);
  const [slideChange, setSlideChange] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [coverFocused, setCoverFocused] = useState(false);
  const now = new Date();
  const slides = (data?.banners ?? []).flatMap((banner) => {
    if (banner.type !== 'promotion') return [{ banner }];
    const { promotion } = banner;
    if (error || !promotion?.enabled || !matchesPromoSchedule(promotion, now) || !matchesPromoDiscount(promotion, now)) return [];
    return [{ banner, promotion }];
  });
  const index = Math.max(0, slides.findIndex(({ banner }) => banner.id === selectedId));
  const current = slides[index];
  const next = slides.length > 1 ? slides[(index + 1) % slides.length] : null;
  const currentId = current?.banner.id;
  const nextId = next?.banner.id;
  const sliding = Boolean(slideChange && slideChange.from === currentId && slideChange.to === nextId);
  const rotating = !pending && !coverFocused && !playing && !slideChange;
  useEffect(() => {
    if (!rotating || !nextId) return;

    let timeout;
    function scheduleRotation() {
      clearTimeout(timeout);
      if (!document.hidden) {
        timeout = setTimeout(() => {
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setSelectedId(nextId);
          } else {
            setSlideChange({ from: currentId, to: nextId });
          }
        }, bannerRotationMs);
      }
    }

    scheduleRotation();
    document.addEventListener('visibilitychange', scheduleRotation);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', scheduleRotation);
    };
  }, [currentId, nextId, rotating]);

  const finishSlide = useCallback(() => {
    if (sliding) setSelectedId(nextId);
    setSlideChange(null);
  }, [nextId, sliding]);
  useEffect(() => {
    if (!slideChange) return;
    const timeout = setTimeout(finishSlide, sliding ? bannerSlideMs + 100 : 0);
    return () => clearTimeout(timeout);
  }, [finishSlide, slideChange, sliding]);

  const player = playing && <DashboardVideoPlayer video={playing} onClose={() => setPlaying(null)} />;

  if (pending) return <LoadingSkeleton label="Loading sidebar banners"><Shimmer variant="media" className="aspect-[2.75] w-full rounded-xl" /></LoadingSkeleton>;

  const rightRailPromotions = error ? [] : (data?.rightRailPromotions ?? []).map((promotion) => ({
    ...promotion, ctaUrl: promotionCheckoutUrl(sidebarBannerDestination(promotion.ctaUrl), promotion),
  }));

  return <div className="space-y-5 empty:hidden">
    <DashboardPromoSlot placement="right-rail-card" eligiblePromotions={rightRailPromotions} />
    {current && <section aria-label="Sidebar banners" aria-roledescription={nextId ? 'carousel' : undefined}
      className="relative isolate overflow-hidden rounded-xl"
      onFocus={(event) => setCoverFocused(event.target.matches(':focus-visible'))}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setCoverFocused(false); }}>
      <div className={`flex ${sliding ? 'transition-transform ease-in-out motion-reduce:transition-none' : ''}`}
        style={sliding ? { transform: 'translateX(-100%)', transitionDuration: `${bannerSlideMs}ms` } : undefined}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && event.propertyName === 'transform') finishSlide();
        }}>
        {[current, next].filter(Boolean).map(({ banner, promotion }, position) => {
          const isNext = position === 1;
          const cover = <SidebarBannerCover banner={banner} promotion={promotion} onPlay={setPlaying} squareCorners />;
          const destination = promotionCheckoutUrl(banner.destination || sidebarBannerDestination(promotion?.ctaUrl), promotion);
          const linkStyle = 'block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary';
          return <div key={banner.id} className="w-full shrink-0" aria-hidden={isNext || undefined} inert={isNext || sliding}>
            {destination?.startsWith('/') ? <Link to={destination} className={linkStyle}>{cover}</Link>
              : destination ? <a href={destination} target="_blank" rel="noopener noreferrer" className={linkStyle}>{cover}</a> : cover}
          </div>;
        })}
      </div>
    </section>}
    {player}
  </div>;
}
