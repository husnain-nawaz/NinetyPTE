import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { FileDropOverlay, useFileDrop } from './fileDrop';

export default function FileManagerDialog({ title, onClose, children, wide = false, fillHeight = false, busy = false, onDropFiles, dropLabel }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const { dragging, handlers } = useFileDrop(onDropFiles, busy);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...handlers}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl open:flex backdrop:bg-slate-950/65 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white ${wide ? 'max-w-4xl' : 'max-w-xl'} ${fillHeight ? 'h-[min(48rem,calc(100dvh-2rem))]' : ''}`}
    >
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 dark:border-zinc-700">
        <h2 id={titleId} className="min-w-0 truncate text-base font-bold" title={title}>{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close dialog" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:cursor-wait disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className={`mx-1 mb-1 min-h-0 px-3 pt-4 pb-3 sm:px-4 sm:pt-5 sm:pb-4 ${fillHeight ? 'flex flex-1 flex-col gap-3 overflow-hidden' : 'space-y-4 overflow-auto overscroll-contain'}`}>
        {children}
      </div>
      {dragging && <FileDropOverlay label={dropLabel} />}
    </dialog>
  );
}
