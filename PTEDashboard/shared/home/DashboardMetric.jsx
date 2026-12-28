import { useEffect, useRef, useState } from 'react';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';

const COUNT_UP_MS = 420;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const COUNT_FORMAT = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const pad = (value) => String(value).padStart(2, '0');
const FORMATS = {
  count: (value) => COUNT_FORMAT.format(value),
  percent: (value) => `${value}%`,
  time: (seconds) => `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`,
  clock: pad,
  decimal: (value) => String(value),
  score: (value) => `${value}/90`,
  progress: (value, total) => `${value}/${total}`,
  range: (value, total) => `${value} – ${total}`,
  streak: (value) => `${value}d streak`,
};

export function DashboardCountUp({ value, format = 'count', total = 0, animateUpdates = true }) {
  const [display, setDisplay] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(REDUCED_MOTION).matches ? { value, total } : { value: 0, total: 0 }
  ));
  const last = useRef(display);
  const finished = useRef(false);

  useEffect(() => {
    let frame;
    const from = last.current;
    const start = performance.now();
    const reducedMotion = window.matchMedia(REDUCED_MOTION);
    const changed = from.value !== value || from.total !== total;
    const animate = changed && (animateUpdates || !finished.current);

    function update(now) {
      const progress = animate && !reducedMotion.matches ? Math.max(0, Math.min(1, (now - start) / COUNT_UP_MS)) : 1;
      const fraction = 1 - (1 - progress) ** 3;
      const next = {
        value: progress === 1 ? value : Math.round(from.value + (value - from.value) * fraction),
        total: progress === 1 ? total : Math.round(from.total + (total - from.total) * fraction),
      };
      if (last.current.value !== next.value || last.current.total !== next.total) {
        last.current = next;
        setDisplay(next);
      }
      if (progress < 1) frame = requestAnimationFrame(update);
      else finished.current = true;
    }

    if (changed) frame = requestAnimationFrame(update);
    else finished.current = true;
    return () => cancelAnimationFrame(frame);
  }, [value, total, animateUpdates]);

  const render = FORMATS[format];
  const exact = render(value, total);
  return <span className="relative inline-block font-counter whitespace-nowrap tabular-nums">
    <span className="opacity-0">{exact}</span>
    <span aria-hidden="true" data-dashboard-counter className="absolute inset-y-0 right-0">{render(display.value, display.total)}</span>
  </span>;
}

export function DashboardMetric({ pending, value, format, total, animateUpdates, fallback = null, className = 'w-[3ch]' }) {
  if (pending) return <Shimmer className={`inline-block h-[0.7em] max-w-full align-[0.08em] ${className}`} />;
  if (value == null) return fallback;
  if (!format) return value;
  return <DashboardCountUp value={value} format={format} total={total} animateUpdates={animateUpdates} />;
}

export function DashboardLoadingLabel({ pending, children, rounded = 'rounded-sm' }) {
  if (!pending) return children;
  return <span className="relative inline-block max-w-full">
    <span className="opacity-0">{children}</span>
    <Shimmer className={`pointer-events-none absolute inset-0 ${rounded}`} />
  </span>;
}

export function DashboardProgressBar({ pending, pct, className, fillClassName }) {
  return (
    <div className={`h-2 overflow-hidden rounded-full ${className}`}>
      {pending
        ? <Shimmer className="size-full rounded-full" />
        : <div className={`home-meter-fill h-full rounded-full ${fillClassName}`} style={{ width: `${pct}%` }} />}
    </div>
  );
}

export const DASHBOARD_RING_SHIMMER = 'shrink-0 rounded-full [mask-image:radial-gradient(circle_closest-side,transparent_66%,black_67%_90%,transparent_91%)]';
