import { useCallback, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, ImageOff, Tag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sidebarBannerDestination } from '../../../backend/shared/sidebarBanners.js';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DashboardPromoSlot, matchesPromoAudience, matchesPromoCountry, matchesPromoSchedule, usePromotions } from '../../../frontend/src/promotions';
import { matchesPromoDiscount } from '../../../frontend/src/promotions/promoPresets';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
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
  const fullImage = imageUrl && (banner.url || promotion.imageMode === 'full-banner-image');
  return <div className="relative isolate flex aspect-[2.75] w-full items-center gap-3 overflow-hidden rounded-xl p-4 text-white"
    style={{ background: `linear-gradient(120deg, ${promotion.bgFrom}, ${promotion.bgTo})` }}>
    {fullImage ? <>
      <img src={imageUrl} alt={banner.title} className="absolute inset-0 size-full object-contain" decoding="async" />
      {coupon && <span className="absolute right-2 bottom-2 rounded-md bg-slate-950/85 px-2 py-0.5 text-xs font-bold">Code {coupon}</span>}
    </> : <>
      {imageUrl ? <img src={imageUrl} alt="" decoding="async" className="h-full w-1/3 shrink-0 rounded-lg object-contain" /> :
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15"><Tag aria-hidden="true" className="size-5" /></span>}
      <div className="min-w-0 space-y-1">
        <p className="line-clamp-1 text-[10px] font-bold uppercase tracking-wide text-white/90">{promotion.eyebrow || banner.title}</p>
        <p className="line-clamp-2 text-sm font-extrabold leading-tight sm:text-base">
          {promotion.headlinePrefix} {promotion.headlineHighlight} {promotion.headlineSuffix}
        </p>
        {coupon && <p className="line-clamp-1 text-xs font-bold text-white/90">Code {coupon}</p>}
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

const carouselControl = 'grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-theme-accent-soft focus-visible:outline-2 focus-visible:outline-theme-primary';

export default function DashboardSidebarBanners({ track }) {
  const { promotions, visitorCountry, refreshWebsitePromotions } = usePromotions();
  const load = useCallback(async (signal) => {
    const result = await readActiveSidebarBanners(track, signal);
    if (result.banners.some(({ type }) => type === 'promotion')) void refreshWebsitePromotions({ signal });
    return result;
  }, [track, refreshWebsitePromotions]);
  const { data, pending } = useStudentLiveData(load, { refreshMs: 60_000 });
  const user = useStoredAuthUser();
  const [selectedId, setSelectedId] = useState(null);
  const [playing, setPlaying] = useState(null);
  const now = new Date();
  const campaigns = new Map(promotions.map((promo) => [promo.id, promo]));
  const slides = (data?.banners ?? []).flatMap((banner) => {
    if (banner.type !== 'promotion') return [{ banner }];
    const promotion = campaigns.get(banner.sourceId);
    if (!promotion?.enabled || !matchesPromoAudience(promotion, user) || !matchesPromoCountry(promotion, visitorCountry) ||
      !matchesPromoSchedule(promotion, now) || !matchesPromoDiscount(promotion, now)) return [];
    return [{ banner, promotion }];
  });
  const index = Math.max(0, slides.findIndex(({ banner }) => banner.id === selectedId));
  const current = slides[index];
  const player = playing && <DashboardVideoPlayer video={playing} onClose={() => setPlaying(null)} />;

  if (pending) return <LoadingSkeleton label="Loading sidebar banners"><Shimmer variant="media" className="aspect-[2.75] w-full rounded-xl" /></LoadingSkeleton>;

  const changeSlide = (step) => setSelectedId(slides[(index + step + slides.length) % slides.length].banner.id);
  const cover = current && <SidebarBannerCover banner={current.banner} promotion={current.promotion} onPlay={setPlaying} />;
  const destination = current?.banner.destination || sidebarBannerDestination(current?.promotion?.ctaUrl);

  return <div className="space-y-5 empty:hidden">
    <DashboardPromoSlot placement="right-rail-card" excludedIds={data?.managedPromotionIds} />
    {current && <section aria-label="Sidebar banners" aria-roledescription={slides.length > 1 ? 'carousel' : undefined}>
      {destination?.startsWith('/') ? (
        <Link to={destination} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-theme-primary">{cover}</Link>
      ) : destination ? (
        <a href={destination} target="_blank" rel="noopener noreferrer" className="block rounded-xl focus-visible:outline-2 focus-visible:outline-theme-primary">{cover}</a>
      ) : cover}
      {slides.length > 1 && <div className="mt-1 flex items-center justify-center gap-2">
        <button type="button" onClick={() => changeSlide(-1)} aria-label="Previous banner" className={carouselControl}><ChevronLeft aria-hidden="true" className="size-5" /></button>
        <span aria-live="polite" className="home-muted min-w-12 text-center text-xs font-semibold tabular-nums">
          {index + 1} / {slides.length}<span className="sr-only"> {current.banner.title}</span>
        </span>
        <button type="button" onClick={() => changeSlide(1)} aria-label="Next banner" className={carouselControl}><ChevronRight aria-hidden="true" className="size-5" /></button>
      </div>}
    </section>}
    {player}
  </div>;
}
