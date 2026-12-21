import { useId, useLayoutEffect, useRef } from 'react';
import { CalendarDays, X } from 'lucide-react';

export default function AdminCalendarPopover({ triggerRef, title, alignStart = false, onDismiss, children }) {
  const dialogRef = useRef(null);
  const headingId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    function position() {
      const anchor = trigger.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      const anchorLeft = alignStart ? anchor.left : anchor.right - dialog.offsetWidth;
      const left = Math.min(anchorLeft, window.innerWidth - dialog.offsetWidth - margin);
      const below = anchor.bottom + gap;
      const above = anchor.top - gap - dialog.offsetHeight;
      const bottomLimit = window.innerHeight - dialog.offsetHeight - margin;
      dialog.style.left = `${Math.max(margin, left)}px`;
      dialog.style.top = `${Math.max(margin, Math.min(bottomLimit, below <= bottomLimit ? below : above))}px`;
    }

    dialog.showModal();
    position();
    dialog.querySelector('[data-calendar-day][tabindex="0"]')?.focus({ preventScroll: true });
    window.addEventListener('resize', position);
    const observer = new ResizeObserver(position);
    observer.observe(dialog);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      dialog.close();
      trigger.focus({ preventScroll: true });
    };
  }, [alignStart, triggerRef]);

  function dismiss() {
    dialogRef.current.close();
    onDismiss();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-1.5rem)] w-[min(20rem,calc(100vw-1.5rem))] max-w-none overflow-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 dark:border-zinc-800">
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays aria-hidden="true" className="size-4 text-cyan-700 dark:text-cyan-300" />
          {title}
        </h2>
        <button type="button" aria-label="Close calendar" onClick={dismiss} className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-400 dark:hover:bg-zinc-800">
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
