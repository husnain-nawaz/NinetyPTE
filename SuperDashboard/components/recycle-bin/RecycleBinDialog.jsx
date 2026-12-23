import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { formatRecordDate } from '../commerce/recordDisplay';
import RecycleRecordConfirmation from './RecycleRecordConfirmation';
import { recycleAction, recycleButton } from './recycleBinStyles';

export default function RecycleBinDialog({ title, read, restore, restoreMessage, onClose, onRestored }) {
  const headingId = useId();
  const dialogRef = useRef(null);
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const [target, setTarget] = useState(null);
  const [notice, setNotice] = useState('');

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    read({ signal: controller.signal }).then((items) => {
      if (!controller.signal.aborted) setResult({ items });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error: error.message || 'Could not load the Recycle Bin.' });
    });
    return () => controller.abort();
  }, [read, reload]);

  return (
    <dialog ref={dialogRef} aria-labelledby={headingId} onCancel={(event) => {
      event.preventDefault();
      onClose();
    }} className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55 dark:border-zinc-800 dark:bg-[#14171c] dark:text-zinc-100">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 p-4 dark:border-zinc-800">
        <h2 id={headingId} className="flex items-center gap-2 text-base font-bold"><Trash2 aria-hidden="true" className="size-4 text-theme-primary dark:text-theme-dark-accent" />{title} Recycle Bin</h2>
        <button type="button" onClick={onClose} aria-label="Close Recycle Bin" className={recycleAction}><X aria-hidden="true" className="size-4" /></button>
      </header>
      {notice && <p role="status" className="px-4 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">{notice}</p>}
      {!result && <p role="status" className="p-4 text-sm text-slate-600 dark:text-zinc-400">Loading Recycle Bin…</p>}
      {result?.error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm text-rose-700 dark:text-rose-300">
        {result.error}<button type="button" className={recycleButton} onClick={() => { setResult(null); setReload((value) => value + 1); }}>Retry</button>
      </div>}
      {result?.items?.length === 0 && <p className="p-8 text-center text-sm text-slate-600 dark:text-zinc-400">The Recycle Bin is empty.</p>}
      {Boolean(result?.items?.length) && <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
        {result.items.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 wrap-break-word">
            <p className="text-sm font-semibold">{item.name}</p>
            <p className="text-xs text-slate-600 dark:text-zinc-400">{item.kind && `${item.kind} · `}Deleted {formatRecordDate(item.deletedAt)}</p>
          </div>
          <button type="button" className={recycleButton} aria-haspopup="dialog" aria-label={`Restore ${item.name}`} onClick={() => setTarget(item)}>
            <RotateCcw aria-hidden="true" className="size-4" /> Restore
          </button>
        </li>)}
      </ul>}
      {target && <RecycleRecordConfirmation restoring label={target.name} message={restoreMessage} onClose={() => setTarget(null)} onConfirm={async () => {
        const restored = await restore(target.id);
        setResult(({ items }) => ({ items: items.filter(({ id }) => id !== target.id) }));
        setNotice(`Restored “${target.name}”.`);
        await onRestored?.(restored);
      }} />}
    </dialog>
  );
}
