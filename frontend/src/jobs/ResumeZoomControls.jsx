import { ZoomIn, ZoomOut } from 'lucide-react';

const minZoom = 50;
const maxZoom = 300;
const zoomStep = 25;
const control = 'grid size-11 cursor-pointer place-items-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-35 dark:text-zinc-200 dark:hover:bg-zinc-800';

export default function ResumeZoomControls({ zoom, onChange, disabled }) {
  return (
    <div role="group" aria-label="CV zoom" className="flex shrink-0 items-center justify-center gap-1 border-t border-slate-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
      <button type="button" aria-label="Zoom out" title="Zoom out" disabled={disabled || zoom <= minZoom}
        onClick={() => onChange(Math.max(minZoom, zoom - zoomStep))} className={control}>
        <ZoomOut aria-hidden="true" className="size-4" />
      </button>
      <span aria-live="polite" className="w-10 text-center text-xs font-semibold tabular-nums text-slate-700 dark:text-zinc-200">{zoom}%</span>
      <button type="button" aria-label="Zoom in" title="Zoom in" disabled={disabled || zoom >= maxZoom}
        onClick={() => onChange(Math.min(maxZoom, zoom + zoomStep))} className={control}>
        <ZoomIn aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
