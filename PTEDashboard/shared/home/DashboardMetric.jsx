import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';

export function DashboardMetric({ pending, value, className = 'w-[3ch]' }) {
  return pending
    ? <Shimmer className={`inline-block h-[0.7em] max-w-full align-[0.08em] ${className}`} />
    : value ?? 'N/A';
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
        : <div className={`h-full rounded-full ${fillClassName}`} style={{ width: `${pct}%` }} />}
    </div>
  );
}

export const DASHBOARD_RING_SHIMMER = 'shrink-0 rounded-full [mask-image:radial-gradient(circle_closest-side,transparent_66%,black_67%_90%,transparent_91%)]';
