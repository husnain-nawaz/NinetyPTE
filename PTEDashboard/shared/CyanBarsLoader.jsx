/**
 * Three-bar cyan vertical wave loader shown while portal routes or data fetch.
 */
export function CyanBarsLoader({ fullScreen = false, className = '' }) {
  const wrapperClass = fullScreen
    ? 'fixed inset-0 z-[100] bg-white flex items-center justify-center'
    : 'w-full flex items-center justify-center py-14';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={`${wrapperClass} ${className}`.trim()}
    >
      <div className="ninetypte-cyan-bars inline-flex items-center gap-[3.5px]">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export default CyanBarsLoader;
