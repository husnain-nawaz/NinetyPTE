import { useId, useLayoutEffect, useRef } from 'react';
import { ShieldMinus } from 'lucide-react';

export default function RoleRemovalDialog({ user, roleNames, hasAdditions, onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const actionLabel = roleNames.length === 1 ? 'Remove role' : 'Remove roles';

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
        finish(onCancel);
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300">
            <ShieldMinus aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 id={titleId} className="text-base font-bold">{actionLabel}?</h2>
            <p id={descriptionId} className="text-sm text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              Confirm removal from <strong className="font-semibold">{user.email}</strong>.
            </p>
          </div>
        </div>
        <ul aria-label="Roles to remove" className="list-disc space-y-1 rounded-lg bg-slate-50 py-2 pr-3 pl-8 text-sm [overflow-wrap:anywhere] dark:bg-zinc-800">
          {roleNames.map((name) => <li key={name}>{name}</li>)}
        </ul>
        {hasAdditions && <p className="text-xs text-slate-600 dark:text-zinc-400">Confirming also saves the roles you’re adding.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => finish(onCancel)} className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Cancel</button>
          <button type="button" onClick={() => finish(onConfirm)} className="cursor-pointer rounded-lg bg-rose-700 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-800">{actionLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
