import { useId, useLayoutEffect, useRef } from 'react';
import { ShieldAlert } from 'lucide-react';

export default function AccountConfirmationDialog({
  title, description, confirmLabel, danger = false, icon: Icon = ShieldAlert, children, onCancel, onConfirm,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function finish(callback) {
    if (!dialogRef.current.open) return;
    dialogRef.current.close();
    callback();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        finish(onCancel);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        finish(onCancel);
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${danger ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'}`}>
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 id={titleId} className="text-base font-bold">{title}</h2>
            <p id={descriptionId} className="text-sm text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">{description}</p>
          </div>
        </div>
        {children}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => finish(onCancel)} className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Cancel</button>
          <button type="button" onClick={() => finish(onConfirm)} className={`cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold text-white ${danger ? 'bg-rose-700 hover:bg-rose-800' : 'bg-cyan-700 hover:bg-cyan-800'}`}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
