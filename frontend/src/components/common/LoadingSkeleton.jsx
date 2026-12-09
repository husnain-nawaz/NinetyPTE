export function Shimmer({ className = '', variant = 'text' }) {
  return <span aria-hidden="true" className={`loading-shimmer loading-shimmer--${variant} ${className}`} />;
}

export function LoadingNumber({ loading, value, className = '' }) {
  if (!loading) return value ?? '—';

  return (
    <>
      <Shimmer variant="number" className={className} />
      <span className="sr-only">Loading</span>
    </>
  );
}

export function LoadingSkeleton({ label, children, className = '' }) {
  return (
    <div role="status" aria-label={label} className={className}>
      {children}
    </div>
  );
}

export function TableRowsSkeleton({ cells, count = 5, cellClassName = 'px-4 py-3' }) {
  return Array.from({ length: count }, (_, row) => (
    <tr key={row} aria-hidden="true">
      {cells.map((className, column) => (
        <td key={column} className={cellClassName}>
          <Shimmer className={className} />
        </td>
      ))}
    </tr>
  ));
}

export function PageContentSkeleton({ label = 'Loading page content', className = '' }) {
  return (
    <LoadingSkeleton label={label} className={`mx-auto max-w-6xl space-y-5 px-5 py-8 sm:px-8 ${className}`}>
      <Shimmer className="h-8 w-3/5 max-w-sm" />
      <div className="space-y-2.5">
        <Shimmer className="h-4 w-full" />
        <Shimmer className="h-4 w-11/12" />
        <Shimmer className="h-4 w-3/4" />
      </div>
      <Shimmer variant="media" className="h-24 w-full sm:h-32" />
    </LoadingSkeleton>
  );
}

export function ChartSkeleton({ label = 'Loading chart', className = 'h-64 sm:h-80' }) {
  return (
    <LoadingSkeleton label={label} className={`loading-chart flex items-end gap-3 rounded-lg border border-slate-200 px-4 pt-4 pb-3 dark:border-zinc-800 sm:gap-6 ${className}`}>
      {[38, 62, 46, 78, 55, 69, 43, 60].map((height, index) => (
        <div key={index} aria-hidden="true" className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2">
          <div style={{ height: `${height}%` }}><Shimmer variant="chart" className="size-full" /></div>
          <Shimmer className="mx-auto h-2 w-2/3" />
        </div>
      ))}
    </LoadingSkeleton>
  );
}
