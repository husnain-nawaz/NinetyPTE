import { useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function PortalDialog({ title, onClose, busy = false, wide = false, fixedHeight = false, children }) {
  const headingId = useId();
  const dialogRef = useRef(null);

  useLayoutEffect(() => {
    const opener = document.activeElement;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={dialogRef} aria-labelledby={headingId} data-page-scroll-lock="always"
    className={`fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'} ${fixedHeight ? 'h-[34rem] flex-col open:flex' : ''} overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/55 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100`}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="flex min-h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-2 dark:border-zinc-700">
      <h2 id={headingId} className="text-lg font-bold leading-snug">{title}</h2>
      <button type="button" aria-label="Close dialog" disabled={busy} onClick={onClose}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800">
        <X aria-hidden="true" className="size-5" />
      </button>
    </div>
    {children}
  </dialog>;
}
