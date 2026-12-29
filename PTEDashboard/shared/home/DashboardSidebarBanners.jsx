import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, ImageOff, Pause, Play, Tag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sidebarBannerDestination } from '../../../backend/shared/sidebarBanners.js';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DashboardPromoSlot, matchesPromoSchedule } from '../../../frontend/src/promotions';
import { matchesPromoDiscount, promotionDiscountLabel } from '../../../frontend/src/promotions/promoPresets';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { DashboardVideoPlayer, VideoCover } from '../videos/DashboardVideos';
import { readActiveSidebarBanners } from './dashboardHomeApi';

function BannerImage({ banner }) {
  const [failed, setFailed] = useState(false);
  return <div className="relative grid aspect-[2.75] w-full place-items-center overflow-hidden rounded-xl bg-slate-100 dark:bg-zinc-800">
    {failed ? <span className="flex items-center gap-2 px-3 text-sm font-semibold">
      <ImageOff aria-hidden="true" className="size-4 shrink-0" />Could not load {banner.title}
    </span> : <img className="absolute inset-0 size-full object-contain" src={banner.url} alt={banner.title}
      decoding="async" onError={() => setFailed(true)} />}
  </div>;
}

function SidebarPromotionCover({ banner, promotion }) {
  const imageUrl = banner.url || (promotion.imageMode !== 'none' && sidebarBannerDestination(promotion.imageUrl)) || '';
  const coupon = promotion.discount?.code;
  const savings = promotionDiscountLabel(promotion.discount);
  const headline = [promotion.headlinePrefix, promotion.headlineHighlight, promotion.headlineSuffix].filter(Boolean).join(' ');
  const discountDetail = [headline.toLowerCase().includes(savings.toLowerCase()) ? '' : savings, coupon ? `Code ${coupon}` : ''].filter(Boolean).join(' · ');
  const fullImage = imageUrl && (banner.url || promotion.imageMode === 'full-banner-image');
  return <div className="relative isolate flex aspect-[2.75] w-full items-center gap-3 overflow-hidden rounded-xl p-4 text-white"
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

export function SidebarBannerCover({ banner, promotion, onPlay }) {
  if (banner.type === 'promotion' && promotion) return <SidebarPromotionCover banner={banner} promotion={promotion} />;
  if (banner.type === 'video') {
    return <button type="button" aria-label={`Play ${banner.title}`} onClick={() => onPlay(banner)}
      className="group block w-full cursor-pointer rounded-xl text-left focus-visible:outline-2 focus-visible:outline-theme-primary">
      <VideoCover key={`${banner.url}:${banner.thumbnailUrl}`} video={banner} banner />
    </button>;
  }
  return banner.url ? <BannerImage key={banner.url} banner={banner} /> :
    <div className="flex aspect-[2.75] items-center justify-between gap-3 rounded-xl bg-theme-secondary p-4 font-bold text-theme-on-secondary">
      <span className="line-clamp-2">{banner.title}</span>
      <ArrowUpRight aria-hidden="true" className="size-5 shrink-0" />
    </div>;
}

const bannerRotationMs = 6000;
const checkoutPaths = new Set(['/pricing', '/v1/buy-subscription', '/v1/core/buy-subscription']);

function promotionDestination(destination, promotion) {
  if (!destination?.startsWith('/') || !promotion?.discount) return destination;
  const url = new URL(destination, window.location.origin);
  if (!checkoutPaths.has(url.pathname)) return destination;
  url.searchParams.set('promotion', promotion.id);
  if (promotion.discount.offerId) url.searchParams.set('offer', promotion.discount.offerId);
  else url.searchParams.delete('offer');
  return `${url.pathname}${url.search}${url.hash}`;
}

export default function DashboardSidebarBanners({ track }) {
  const load = useCallback((signal) => readActiveSidebarBanners(track, signal), [track]);
  const { data, pending, error } = useStudentLiveData(load, { refreshMs: 60_000 });
  const [selectedId, setSelectedId] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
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
  const currentId = current?.banner.id;
  const nextId = slides.length > 1 ? slides[(index + 1) % slides.length].banner.id : null;
  const rotating = !pending && !paused && !hovering && !coverFocused && !playing;
  useEffect(() => {
    if (!rotating || !nextId) return;

    let timeout;
    function scheduleRotation() {
      clearTimeout(timeout);
      if (!document.hidden) timeout = setTimeout(() => setSelectedId(nextId), bannerRotationMs);
    }

    scheduleRotation();
    document.addEventListener('visibilitychange', scheduleRotation);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', scheduleRotation);
    };
  }, [currentId, nextId, rotating]);

  const player = playing && <DashboardVideoPlayer video={playing} onClose={() => setPlaying(null)} />;

  if (pending) return <LoadingSkeleton label="Loading sidebar banners"><Shimmer variant="media" className="aspect-[2.75] w-full rounded-xl" /></LoadingSkeleton>;

  const cover = current && <SidebarBannerCover banner={current.banner} promotion={current.promotion} onPlay={setPlaying} />;
  const destination = promotionDestination(current?.banner.destination || sidebarBannerDestination(current?.promotion?.ctaUrl), current?.promotion);
  const rightRailPromotions = error ? [] : (data?.rightRailPromotions ?? []).map((promotion) => ({
    ...promotion, ctaUrl: promotionDestination(sidebarBannerDestination(promotion.ctaUrl), promotion),
  }));

  return <div className="space-y-5 empty:hidden">
    <DashboardPromoSlot placement="right-rail-card" eligiblePromotions={rightRailPromotions} />
    {current && <section aria-label="Sidebar banners" aria-roledescription={nextId ? 'carousel' : undefined} className="relative isolate">
      {nextId && <button type="button" onClick={() => setPaused((value) => !value)}
        aria-label={paused ? 'Resume banner rotation' : 'Pause banner rotation'} title={paused ? 'Resume rotation' : 'Pause rotation'}
        className="absolute top-1.5 right-1.5 z-10 grid size-11 cursor-pointer place-items-center rounded-lg bg-slate-950/70 text-white hover:bg-slate-950/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary">
        {paused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
      </button>}
      <div onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovering(true); }}
        onPointerLeave={() => setHovering(false)} onFocus={() => setCoverFocused(true)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setCoverFocused(false); }}>
        {destination?.startsWith('/') ? (
          <Link to={destination} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-theme-primary">{cover}</Link>
        ) : destination ? (
          <a href={destination} target="_blank" rel="noopener noreferrer" className="block rounded-xl focus-visible:outline-2 focus-visible:outline-theme-primary">{cover}</a>
        ) : cover}
      </div>
    </section>}
    {player}
  </div>;
}
