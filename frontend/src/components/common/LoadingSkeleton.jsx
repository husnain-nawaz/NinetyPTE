export function Shimmer({ className = '', variant = 'text' }) {
  return <span aria-hidden="true" className={`loading-shimmer loading-shimmer--${variant} ${className}`} />;
}

export function LoadingNumber({ loading, value, fallback = '—', className = '' }) {
  if (!loading) return value ?? fallback;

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

export function ListRowsSkeleton({ label, count = 3, className = '' }) {
  return (
    <LoadingSkeleton label={label} className={`divide-y divide-slate-100 dark:divide-zinc-800 ${className}`}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex min-h-14 items-center justify-between gap-4 px-2 py-2.5">
          <div className="w-full max-w-72 space-y-2">
            <Shimmer className="h-4 w-4/5" />
            <Shimmer className="h-3 w-2/3" />
          </div>
          <Shimmer className="h-7 w-16 shrink-0" />
        </div>
      ))}
    </LoadingSkeleton>
  );
}

export function TableRowsSkeleton({ cells, count = 5, cellClassName = 'px-4 py-3', columnClassNames = [] }) {
  return Array.from({ length: count }, (_, row) => (
    <tr key={row} aria-hidden="true">
      {cells.map((className, column) => (
        <td key={column} className={`${cellClassName} ${columnClassNames[column] ?? ''}`}>
          <Shimmer className={className} />
        </td>
      ))}
    </tr>
  ));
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
