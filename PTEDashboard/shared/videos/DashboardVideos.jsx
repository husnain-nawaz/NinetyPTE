import { useCallback, useState } from 'react';
import { Clapperboard, LoaderCircle, Play } from 'lucide-react';
import { dashboardImageUrl, dashboardVideoSource } from '../../../backend/shared/dashboardContent.js';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { readDashboardContent } from '../home/dashboardHomeApi';
import PortalDialog from '../PortalDialog';

export function useDashboardContent(track) {
  const load = useCallback(async (signal) => {
    const data = await readDashboardContent(track, signal);
    if (data.track !== track) throw new Error('The guides could not be loaded for this track.');
    return data;
  }, [track]);
  return useStudentLiveData(load, { refreshMs: 60_000 });
}

export function VideoCover({ video, banner = false, squareCorners = false }) {
  const source = dashboardVideoSource(video.url);
  const [imageState, setImageState] = useState('loading');
  const imageUrl = dashboardImageUrl(video.thumbnailUrl) || (source?.type === 'youtube' ? `https://i.ytimg.com/vi/${source.id}/hqdefault.jpg` : '');
  const showImage = imageUrl && imageState !== 'error';

  return <div className={`relative isolate grid w-full place-items-center overflow-hidden bg-theme-secondary text-white ${squareCorners ? '' : 'rounded-xl'} ${banner ? 'aspect-[2.75]' : 'aspect-video'}`}>
    {showImage && <>
      <img src={imageUrl} alt="" decoding="async" onLoad={() => setImageState('ready')} onError={() => setImageState('error')}
        className={`absolute inset-0 size-full ${banner ? 'object-contain' : 'object-cover'} ${imageState === 'ready' ? 'opacity-100' : 'opacity-0'}`} />
      {imageState === 'loading' && <Shimmer variant="media" className="absolute inset-0 size-full rounded-none" />}
    </>}
    {(!showImage || imageState === 'ready') && <span className="relative grid size-10 place-items-center rounded-full bg-black/55 ring-1 ring-white/55 group-hover:bg-black/75">
      <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
    </span>}
    {banner && <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-4 pt-6 pb-3 text-sm font-semibold leading-snug">
      <span className="line-clamp-2">{video.title}</span>
    </div>}
  </div>;
}

export function DashboardVideoTile({ video, onSelect, compact = false }) {
  const published = video.publishedAt && new Date(video.publishedAt);
  return <button type="button" onClick={() => onSelect(video)}
    className={`group min-w-0 cursor-pointer text-left ${compact ? 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 sm:gap-4' : 'flex flex-col gap-2.5'}`}>
    <VideoCover key={`${video.url}:${video.thumbnailUrl ?? ''}`} video={video} />
    <span className="min-w-0">
      <span className="line-clamp-2 text-sm leading-snug font-semibold group-hover:text-theme-primary">{video.title}</span>
      {!compact && video.description && <span className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">{video.description}</span>}
      {published && Number.isFinite(published.getTime()) && <time dateTime={video.publishedAt} className="mt-1.5 block text-xs text-slate-500 dark:text-zinc-400">
        {published.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
      </time>}
    </span>
  </button>;
}

export function DashboardVideoSkeleton({ compact = false }) {
  return <div className={compact ? 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 sm:gap-4' : 'space-y-2.5'}>
    <Shimmer variant="media" className="aspect-video w-full rounded-xl" />
    <div className="w-full space-y-1.5"><Shimmer className="h-3.5 w-11/12" /><Shimmer className="h-3.5 w-4/5" /><Shimmer className="mt-2 h-2.5 w-16" /></div>
  </div>;
}

function VideoPlaybackFrame({ source, video }) {
  const [status, setStatus] = useState('loading');
  const loading = status === 'loading';
  const mediaClass = 'absolute inset-0 size-full';
  return <div>
    <div className="relative isolate aspect-video w-full overflow-hidden rounded-xl bg-black" aria-busy={loading}>
      {source.type === 'youtube' ? <iframe title={video.title} className={`${mediaClass}${loading ? ' invisible' : ''}`} allowFullScreen onLoad={() => setStatus('ready')}
        src={`https://www.youtube-nocookie.com/embed/${source.id}?autoplay=1`} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
        : <video controls playsInline preload="metadata" aria-label={video.title} className={mediaClass} src={source.url}
          poster={loading ? undefined : dashboardImageUrl(video.thumbnailUrl) || undefined} onLoadedMetadata={() => setStatus('ready')} onError={() => setStatus('error')} />}
      {loading && <div role="status" aria-label="Loading video" className="pointer-events-none absolute inset-0 grid place-items-center">
        <span className="grid size-12 place-items-center rounded-full bg-black text-white ring-1 ring-white/20">
          <LoaderCircle aria-hidden="true" className="size-6 motion-safe:animate-spin" />
        </span>
      </div>}
    </div>
    {status === 'error' && <p role="status" className="mt-3 text-sm">The video could not be played here.</p>}
    {source.type === 'file' && <a href={source.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-theme-primary underline [.student-home_&]:no-underline">
      Open video
    </a>}
  </div>;
}

export function DashboardVideoPlayback({ video }) {
  const source = dashboardVideoSource(video.url);
  return source ? <VideoPlaybackFrame key={source.url} source={source} video={video} />
    : <p className="text-sm text-slate-600">This video is unavailable.</p>;
}

export function DashboardVideoPlayer({ video, onClose }) {
  return <PortalDialog title={video.title} onClose={onClose} wide>
    <div className="space-y-3 p-4 sm:p-5">
      <DashboardVideoPlayback video={video} />
      {video.description && <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-zinc-300">{video.description}</p>}
    </div>
  </PortalDialog>;
}

export function DashboardVideoEmpty({ children = 'Video guides will appear here when published.', className = 'min-h-24' }) {
  return <div className={`grid place-items-center rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500 dark:border-zinc-700 dark:text-zinc-400 ${className}`}>
    <div><Clapperboard aria-hidden="true" className="mx-auto mb-2 size-5" /><p>{children}</p></div>
  </div>;
}
