import { useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function SupportError({ children }) {
  return children ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">{children}</p> : null;
}

export function SupportDialog({ title, onClose, busy, children }) {
  const ref = useRef(null);
  const heading = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function cancel(event) {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    event.stopPropagation();
    if (!busy) onClose();
  }

  return (
    <dialog ref={ref} aria-labelledby={heading} onCancel={cancel}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl open:flex open:flex-col backdrop:bg-slate-950/65 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2 dark:border-zinc-700 sm:px-5">
        <h2 id={heading} className="min-w-0 break-words font-bold">{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close dialog"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-zinc-800">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">{children}</div>
    </dialog>
  );
}
