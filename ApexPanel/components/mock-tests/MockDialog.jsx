import { useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { iconButton } from './mockTestControls';
import './mockDialog.css';

export default function MockDialog({ title, description, closeLabel, onClose, busy, picker, toolbar, footer, children }) {
  const id = useId();
  const dialog = useRef(null);
  const heading = useRef(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element.showModal();
    heading.current.focus({ preventScroll: true });
    return () => {
      element.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  function dismiss(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!busy && !event.repeat) onClose();
  }

  return <dialog ref={dialog} aria-labelledby={id} closedby={busy ? 'none' : undefined}
    className={`apex-mock-dialog fixed inset-0 m-auto w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl open:flex sm:w-[calc(100%-2rem)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 ${picker ? 'apex-mock-picker max-w-2xl' : 'max-w-4xl'}`}
    onCancel={dismiss}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) dismiss(event);
    }}>
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 sm:px-5 dark:border-zinc-700">
      <div className="min-w-0">
        <h2 ref={heading} id={id} tabIndex={-1} className="truncate text-lg font-bold focus:outline-none" title={title}>{title}</h2>
        {description && <p className="text-xs text-slate-600 dark:text-zinc-400">{description}</p>}
      </div>
      <button type="button" aria-label={closeLabel} className={iconButton} disabled={busy} onClick={onClose}>
        <X aria-hidden="true" className="size-4" />
      </button>
    </header>
    {toolbar}
    {children}
    {footer && <footer className="shrink-0 border-t border-slate-200 px-4 py-2.5 sm:px-5 dark:border-zinc-700">{footer}</footer>}
  </dialog>;
}
