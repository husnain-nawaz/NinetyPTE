import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const labelDuration = 2000;

export default function QuestionActionButton({
  label, icon: Icon, disabled, danger, onClick,
  'aria-label': accessibleLabel = label, 'aria-haspopup': popup,
}) {
  const [position, setPosition] = useState(null);
  const timer = useRef(null);
  const press = useRef(null);
  const held = useRef(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!position) return;
    const hide = () => setPosition(null);
    window.addEventListener('resize', hide);
    window.addEventListener('scroll', hide, true);
    return () => {
      window.removeEventListener('resize', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, [position]);

  function show(button) {
    const bounds = button.getBoundingClientRect();
    const margin = Math.min(96, window.innerWidth / 2);
    setPosition({
      left: Math.min(window.innerWidth - margin, Math.max(margin, bounds.left + bounds.width / 2)),
      top: bounds.top >= 40 ? bounds.top - 6 : bounds.bottom + 6,
      transform: bounds.top >= 40 ? 'translate(-50%, -100%)' : 'translateX(-50%)',
    });
  }

  function hide() {
    window.clearTimeout(timer.current);
    setPosition(null);
  }

  function startPress(event) {
    held.current = false;
    if (event.pointerType === 'mouse') return;
    hide();
    press.current = { x: event.clientX, y: event.clientY };
    const button = event.currentTarget;
    timer.current = window.setTimeout(() => {
      held.current = true;
      show(button);
    }, labelDuration);
  }

  function endPress() {
    press.current = null;
    window.clearTimeout(timer.current);
    if (held.current) timer.current = window.setTimeout(hide, labelDuration);
  }

  return (
    <>
      <button
        type="button"
        aria-label={accessibleLabel}
        aria-haspopup={popup}
        disabled={disabled}
        className={`grid size-11 shrink-0 touch-manipulation cursor-pointer select-none place-items-center rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-50 [-webkit-touch-callout:none] dark:border-zinc-700 ${
          danger ? 'text-rose-700 hover:border-rose-500 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40'
            : 'text-slate-700 hover:border-cyan-500 hover:bg-cyan-50 dark:text-zinc-200 dark:hover:bg-cyan-950/40'
        }`}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') show(event.currentTarget); }}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') hide(); }}
        onPointerDown={startPress}
        onPointerMove={(event) => {
          const start = press.current;
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
            press.current = null;
            hide();
          }
        }}
        onPointerUp={endPress}
        onPointerCancel={() => { press.current = null; hide(); }}
        onContextMenu={(event) => { if (press.current || held.current) event.preventDefault(); }}
        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) show(event.currentTarget); }}
        onBlur={hide}
        onKeyDown={(event) => { if (event.key === 'Escape') hide(); }}
        onClick={(event) => {
          if (held.current && event.detail > 0) return;
          hide();
          onClick();
        }}
      >
        <Icon aria-hidden="true" className="size-[18px]" />
      </button>
      {position && createPortal(
        <span
          role="tooltip"
          aria-hidden="true"
          style={position}
          className="pointer-events-none fixed z-40 max-w-[calc(100vw-1rem)] rounded-md bg-slate-900 px-2.5 py-1.5 text-center text-xs font-medium text-white shadow-md"
        >
          {label}
        </span>,
        document.body,
      )}
    </>
  );
}
