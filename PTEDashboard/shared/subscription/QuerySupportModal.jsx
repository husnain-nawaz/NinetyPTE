import { useEffect, useRef } from 'react';
import TawkSupportLink from '../contact/TawkSupportLink';

export default function QuerySupportModal({ isOpen, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (isOpen) dialogRef.current.showModal();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="portal-query-modal-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 shadow-2xl backdrop:bg-slate-900/45"
    >
      <h2 id="portal-query-modal-title" className="text-lg font-extrabold text-[#0b4a7b]">Chat with support</h2>
      <p className="mt-2 text-sm text-slate-600">Message our team in Tawk for help.</p>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        <form method="dialog">
          <button type="submit" className="min-h-10 rounded-full border border-slate-300 px-4 text-xs font-bold text-slate-600">
            Close
          </button>
        </form>
        <TawkSupportLink className="inline-flex min-h-10 items-center rounded-full bg-[#0b4a7b] px-4 text-xs font-bold text-white hover:bg-[#08385f]" />
      </div>
    </dialog>
  );
}
