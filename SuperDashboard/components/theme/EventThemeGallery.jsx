import { useState } from 'react';
import { CalendarClock, Check, Eye, EyeOff } from 'lucide-react';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { EVENT_THEME_PRESETS } from '../../../frontend/src/theme';

const artwork = import.meta.glob('../../../frontend/src/theme/events/*/artwork.webp', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

const actionClass = 'inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';
const secondaryAction = `${actionClass} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800`;

function EventArtwork({ preset, src }) {
  const [status, setStatus] = useState('loading');
  const ready = status === 'ready';
  const hasArtwork = src && status !== 'failed';

  return (
    <div
      aria-hidden="true"
      className="relative isolate aspect-[2/1] shrink-0 overflow-hidden"
      style={{ backgroundColor: preset.swatches[0] }}
    >
      {hasArtwork && (
        <>
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={() => setStatus('ready')}
            onError={() => setStatus('failed')}
            className={`absolute inset-0 size-full object-cover object-right ${ready ? 'opacity-100' : 'opacity-0'} ${preset.id === 'event-black-friday' ? 'grayscale' : ''}`}
          />
          <Shimmer
            variant="media"
            className={`absolute inset-0 rounded-none motion-safe:transition-opacity motion-safe:duration-300 ${ready ? 'opacity-0 [animation:none]' : ''}`}
          />
        </>
      )}
      <div className="absolute bottom-2.5 left-2.5 flex gap-1.5 rounded-full border border-white/30 bg-black/55 p-1.5">
        {preset.swatches.map((color) => <span key={color} className="size-3 rounded-full border border-white/40" style={{ backgroundColor: color }} />)}
      </div>
    </div>
  );
}

export default function EventThemeGallery({ activeId, previewId, busy, onPreview, onApply, onSchedule }) {
  return (
    <section aria-labelledby="event-preset-heading" className="@container min-w-0">
      <div className="mb-4">
        <h2 id="event-preset-heading" className="text-lg font-black tracking-tight text-slate-900 dark:text-zinc-100">Event Theme Presets</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Preview a design, apply it site-wide, or schedule it by country.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 @min-[32rem]:grid-cols-2 @min-[55rem]:grid-cols-4">
        {EVENT_THEME_PRESETS.map((preset) => {
          const artworkUrl = artwork[`../../../frontend/src/theme/events/${preset.id.slice('event-'.length)}/artwork.webp`];
          const active = activeId === preset.id;
          const previewing = previewId === preset.id;
          const PreviewIcon = previewing ? EyeOff : Eye;

          return (
            <article
              key={preset.id}
              className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-[#14171c] ${previewing ? 'border-theme-primary' : 'border-slate-200 dark:border-zinc-800'}`}
            >
              <EventArtwork preset={preset} src={artworkUrl} />
              <div className="flex flex-1 flex-col gap-3 p-3.5">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-zinc-100">{preset.name}</h3>
                  <p className="mt-1 min-h-8 text-xs leading-4 text-slate-600 dark:text-zinc-400">{preset.description}</p>
                </div>
                <div className="mt-auto flex flex-wrap gap-1.5">
                  <button type="button" className={secondaryAction} onClick={() => onPreview(preset)} disabled={busy} aria-pressed={previewing} aria-label={`${previewing ? 'Stop previewing' : 'Preview'} ${preset.name}`}>
                    <PreviewIcon aria-hidden="true" className="size-3.5" /> {previewing ? 'Stop' : 'Preview'}
                  </button>
                  <button type="button" className={secondaryAction} onClick={() => onSchedule(preset)} disabled={busy} aria-haspopup="dialog" aria-label={`Schedule ${preset.name}`} title="Schedule">
                    <CalendarClock aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={`${actionClass} grow bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover`}
                    onClick={() => onApply(preset)}
                    disabled={busy || active}
                    aria-haspopup={active ? undefined : 'dialog'}
                    aria-label={`${active ? 'Applied' : 'Apply'} ${preset.name}`}
                  >
                    {active && <Check aria-hidden="true" className="size-3.5" />} {active ? 'Applied' : 'Apply'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
