import { CalendarClock, Check, Eye, EyeOff, Flame, Gift, Ghost, Lamp, MoonStar, PartyPopper, Sparkles, Zap } from 'lucide-react';
import { EVENT_THEME_PRESETS } from '../../../frontend/src/theme';

const eventIcons = {
  'event-new-year': PartyPopper,
  'event-lunar-new-year': Lamp,
  'event-ramadan': MoonStar,
  'event-eid': Gift,
  'event-diwali': Flame,
  'event-halloween': Ghost,
  'event-christmas': Sparkles,
  'event-black-friday': Zap,
};

const actionClass = 'inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';
const secondaryAction = `${actionClass} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800`;

export default function EventThemeGallery({ activeId, previewId, busy, onPreview, onApply, onSchedule }) {
  return (
    <section aria-labelledby="event-preset-heading" className="@container min-w-0">
      <div className="mb-4">
        <h2 id="event-preset-heading" className="text-lg font-black tracking-tight text-slate-900 dark:text-zinc-100">Event Theme Presets</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Preview a design, apply it site-wide, or schedule it by country.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 @min-[32rem]:grid-cols-2 @min-[55rem]:grid-cols-4">
        {EVENT_THEME_PRESETS.map((preset) => {
          const [ink, brand, detail] = preset.swatches;
          const Icon = eventIcons[preset.id];
          const active = activeId === preset.id;
          const previewing = previewId === preset.id;
          const PreviewIcon = previewing ? EyeOff : Eye;

          return (
            <article
              key={preset.id}
              className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-[#14171c] ${previewing ? 'border-theme-primary' : 'border-slate-200 dark:border-zinc-800'}`}
            >
              <div
                aria-hidden="true"
                className="relative isolate flex h-23 items-center justify-between overflow-hidden px-4"
                style={{ background: `linear-gradient(118deg, ${ink} 15%, ${brand})`, color: detail }}
              >
                <span className="absolute -top-12 -right-7 size-44 rotate-45 rounded-[34px] border border-current opacity-30" />
                <span className="absolute -top-9 -right-4 size-36 rotate-45 rounded-3xl border border-current opacity-35" />
                <Icon className="relative size-9" strokeWidth={1.35} />
                <div className="relative flex gap-1.5 rounded-full border border-white/25 bg-black/30 p-1.5">
                  {preset.swatches.map((color) => <span key={color} className="size-3 rounded-full border border-white/40" style={{ backgroundColor: color }} />)}
                </div>
              </div>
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
