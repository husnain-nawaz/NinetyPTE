import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export default function FileManagerDialog({ title, onClose, children, wide = false }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/65 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white ${wide ? 'max-w-4xl' : 'max-w-xl'}`}
    >
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 dark:border-zinc-700">
        <h2 id={titleId} className="min-w-0 truncate text-base font-bold" title={title}>{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close dialog" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </dialog>
  );
}
