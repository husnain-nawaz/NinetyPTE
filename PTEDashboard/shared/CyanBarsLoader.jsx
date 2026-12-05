import { useEffect, useState } from 'react';

/**
 * Three-bar cyan vertical wave loader shown while portal routes or data fetch.
 */
export function CyanBarsLoader({ fullScreen = false, active = true, className = '' }) {
  const wrapperClass = fullScreen
    ? 'ninetypte-glass-loader'
    : 'w-full flex items-center justify-center py-14';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      aria-hidden={fullScreen && !active ? true : undefined}
      data-loading={fullScreen ? active : undefined}
      className={`${wrapperClass} ${className}`.trim()}
    >
      <div className="ninetypte-cyan-bars" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

/**
 * Displays the loader over the route while it initializes.
 */
export function PortalLoadGate({
  children,
  loading,
  refreshKey = '',
  delayMs = 180,
}) {
  const [readyKey, setReadyKey] = useState(null);

  useEffect(() => {
    if (loading !== undefined) return undefined;
    const timer = setTimeout(() => setReadyKey(refreshKey), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs, loading, refreshKey]);

  const isBusy = loading !== undefined ? Boolean(loading) : readyKey !== refreshKey;
  return (
    <>
      {children}
      <CyanBarsLoader fullScreen active={isBusy} />
    </>
  );
}

export default CyanBarsLoader;
