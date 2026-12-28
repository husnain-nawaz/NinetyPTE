import { useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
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

export function SidebarBannerCover({ banner, onPlay }) {
  if (banner.type === 'video') {
    return <button type="button" aria-label={`Play ${banner.title}`} onClick={() => onPlay(banner)}
      className="group block w-full cursor-pointer rounded-xl text-left focus-visible:outline-2 focus-visible:outline-theme-primary">
      <VideoCover key={`${banner.url}:${banner.thumbnailUrl}`} video={banner} banner />
    </button>;
  }
  return <BannerImage key={banner.url} banner={banner} />;
}

const carouselControl = 'grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-theme-accent-soft focus-visible:outline-2 focus-visible:outline-theme-primary';

export default function DashboardSidebarBanners() {
  const { data, pending } = useStudentLiveData(readActiveSidebarBanners, { refreshMs: 60_000 });
  const [selectedId, setSelectedId] = useState(null);
  const [playing, setPlaying] = useState(null);
  const banners = data?.banners ?? [];
  const index = Math.max(0, banners.findIndex((banner) => banner.id === selectedId));
  const current = banners[index];
  const player = playing && <DashboardVideoPlayer video={playing} onClose={() => setPlaying(null)} />;

  if (pending) return <LoadingSkeleton label="Loading sidebar banners"><Shimmer variant="media" className="aspect-[2.75] w-full rounded-xl" /></LoadingSkeleton>;
  if (!current && !player) return null;

  const changeSlide = (step) => setSelectedId(banners[(index + step + banners.length) % banners.length].id);
  const cover = current && <SidebarBannerCover banner={current} onPlay={setPlaying} />;
  const destination = current?.type === 'image' ? current.destination : '';

  return <div>
    {current && <section aria-label="Sidebar banners" aria-roledescription={banners.length > 1 ? 'carousel' : undefined}>
      {destination?.startsWith('/') ? (
        <Link to={destination} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-theme-primary">{cover}</Link>
      ) : destination ? (
        <a href={destination} target="_blank" rel="noopener noreferrer" className="block rounded-xl focus-visible:outline-2 focus-visible:outline-theme-primary">{cover}</a>
      ) : cover}
      {banners.length > 1 && <div className="mt-1 flex items-center justify-center gap-2">
        <button type="button" onClick={() => changeSlide(-1)} aria-label="Previous banner" className={carouselControl}><ChevronLeft aria-hidden="true" className="size-5" /></button>
        <span aria-live="polite" className="home-muted min-w-12 text-center text-xs font-semibold tabular-nums">
          {index + 1} / {banners.length}<span className="sr-only"> {current.title}</span>
        </span>
        <button type="button" onClick={() => changeSlide(1)} aria-label="Next banner" className={carouselControl}><ChevronRight aria-hidden="true" className="size-5" /></button>
      </div>}
    </section>}
    {player}
  </div>;
}
