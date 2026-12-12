import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const HOVER_DELAY_MS = 550;
const controlClass = 'relative grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-400';
const defaultClass = 'border-slate-200 bg-white text-slate-600 hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-800 dark:border-zinc-700 dark:bg-[#1a1f28] dark:text-zinc-200 dark:hover:border-cyan-500 dark:hover:text-cyan-200';
const activeClass = 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200';
const dangerClass = 'border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-zinc-700 dark:bg-[#1a1f28] dark:text-zinc-200 dark:hover:border-rose-500 dark:hover:text-rose-300';

export default function DashboardToolbarAction({
  label, accessibleLabel = label, to, active, danger, onClick, children, ...props
}) {
  const [showLabel, setShowLabel] = useState(false);
  const timerRef = useRef(null);
  const Control = to ? Link : 'button';

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  useEffect(() => {
    if (!showLabel) return;
    function dismissOnEscape(event) {
      if (event.key === 'Escape') {
        window.clearTimeout(timerRef.current);
        setShowLabel(false);
      }
    }
    window.addEventListener('keydown', dismissOnEscape);
    return () => window.removeEventListener('keydown', dismissOnEscape);
  }, [showLabel]);

  function hideLabel() {
    window.clearTimeout(timerRef.current);
    setShowLabel(false);
  }

  return (
    <span
      className="relative inline-flex shrink-0"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
          timerRef.current = window.setTimeout(() => setShowLabel(true), HOVER_DELAY_MS);
        }
      }}
      onPointerLeave={hideLabel}
    >
      <Control
        {...props}
        {...(to ? { to } : { type: 'button' })}
        aria-label={accessibleLabel}
        className={`${controlClass} ${active ? activeClass : danger ? dangerClass : defaultClass}`}
        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setShowLabel(true); }}
        onBlur={hideLabel}
        onClick={(event) => {
          hideLabel();
          onClick?.(event);
        }}
      >
        {children}
      </Control>
      {showLabel && (
        <span aria-hidden="true" className={`absolute top-full z-30 whitespace-nowrap pt-2 ${danger ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>
          <span className="block rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-md dark:bg-zinc-100 dark:text-zinc-900">{label}</span>
        </span>
      )}
    </span>
  );
}
