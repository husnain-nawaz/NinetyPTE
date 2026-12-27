import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

/** Confirmation dialog for changes to saved data. */
export default function ConfirmDeleteModal({
  open,
  title = 'Confirm Delete',
  message = 'Are you sure you want to delete this item? This action cannot be undone.',
  itemLabel = '',
  confirmLabel = 'Yes, Delete',
  busyLabel = 'Deleting...',
  confirmIcon: ConfirmIcon = Trash2,
  cancelLabel = 'Cancel',
  darkMode = false,
  busy = false,
  confirmDisabled = false,
  error = '',
  native = false,
  primary = false,
  children,
  onConfirm,
  onCancel,
}) {
  const headingId = useId();
  const dialogRef = useRef(null);
  const nativeRef = useRef(null);

  useLayoutEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const nativeDialog = nativeRef.current;
    nativeDialog?.showModal();
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      nativeDialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, native]);

  useLayoutEffect(() => {
    if (open && native && busy) dialogRef.current?.focus({ preventScroll: true });
  }, [open, native, busy]);

  useEffect(() => {
    if (!open || busy || native) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, native, onCancel]);

  if (!open) return null;

  const content = (
      <div
        ref={dialogRef}
        role={native ? undefined : 'dialog'}
        aria-modal={native ? undefined : true}
        aria-labelledby={native ? undefined : headingId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className={`relative max-h-full w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border p-6 shadow-2xl ${
          darkMode
            ? 'border-zinc-800 bg-[#14171c] text-zinc-100'
            : 'border-slate-200 bg-white text-slate-900 dark:border-zinc-800 dark:bg-[#14171c] dark:text-zinc-100'
        }`}
      >
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          aria-label="Close confirmation dialog"
          className={`absolute top-4 right-4 rounded-lg p-1.5 transition cursor-pointer disabled:opacity-40 ${
            darkMode ? 'text-zinc-400 hover:bg-zinc-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white'
          }`}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 pr-6">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
            primary ? 'border-cyan-600/30 bg-cyan-600/10 text-cyan-700 dark:text-cyan-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
          }`}>
            {primary ? <ConfirmIcon aria-hidden="true" className="h-5 w-5" /> : <AlertTriangle aria-hidden="true" className="h-5 w-5" />}
          </div>

          <div className="min-w-0 space-y-1.5">
            <h3 id={headingId} className={`text-base font-black ${darkMode ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
              {title}
            </h3>
            <p className={`text-xs leading-relaxed ${darkMode ? 'text-zinc-300' : 'text-slate-600 dark:text-zinc-300'}`}>
              {message}
            </p>
            {itemLabel && (
              <p
                className={`inline-block max-w-full truncate rounded-lg border px-2.5 py-1 text-xs font-bold ${
                  darkMode
                    ? 'border-zinc-700 bg-[#181c23] text-rose-300'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-zinc-700 dark:bg-[#181c23] dark:text-rose-300'
                }`}
              >
                {itemLabel}
              </p>
            )}
          </div>
        </div>

        {children && <div className="mt-4">{children}</div>}
        {error && <p role="alert" className="mt-4 text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={`rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
              darkMode
                ? 'border-zinc-700 bg-[#181c23] text-zinc-200 hover:bg-zinc-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-[#181c23] dark:text-zinc-200 dark:hover:bg-zinc-800'
            }`}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy || confirmDisabled}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs transition cursor-pointer disabled:opacity-50 ${
              primary ? 'bg-cyan-700 hover:bg-cyan-800' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            <ConfirmIcon aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{busy ? busyLabel : confirmLabel}</span>
          </button>
        </div>
      </div>
  );

  if (native) {
    function dismiss(event) {
      event.preventDefault();
      event.stopPropagation();
      if (!busy && !event.repeat) onCancel?.();
    }

    return (
      <dialog
        ref={nativeRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        closedby={busy ? 'none' : undefined}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-transparent p-0 backdrop:bg-slate-950/60 backdrop:backdrop-blur-xs"
        onCancel={dismiss}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) dismiss(event);
        }}
        onClick={(event) => { if (!busy && event.target === event.currentTarget) onCancel?.(); }}
      >
        {content}
      </dialog>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={() => !busy && onCancel?.()}
    >
      {content}
    </div>
  );
}
