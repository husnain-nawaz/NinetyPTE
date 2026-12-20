import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

/**
 * Reusable verification confirmation modal shown before any delete/remove action
 * across Super Admin, Student Dashboard, Practice Arena, Mock Tests, and Notifications.
 */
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
  onConfirm,
  onCancel,
}) {
  const headingId = useId();
  const dialogRef = useRef(null);

  useLayoutEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open || busy) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={() => !busy && onCancel?.()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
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
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500">
            <AlertTriangle className="h-5 w-5" />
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
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <ConfirmIcon aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{busy ? busyLabel : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
