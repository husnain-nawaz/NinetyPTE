import { useEffect } from 'react';
import { LogOut, X } from 'lucide-react';

/**
 * Confirmation dialog shown before logging out from the portal or Super Admin.
 */
export default function LogoutConfirmModal({ isOpen, onClose, onConfirm }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm logout"
        className="relative w-full max-w-md rounded-2xl bg-white dark:bg-[#14171c] dark:border dark:border-zinc-800 p-7 shadow-2xl text-center space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close logout confirmation"
          className="absolute right-4 top-4 w-7 h-7 rounded-full border border-slate-200 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        <div className="mx-auto w-11 h-11 rounded-xl bg-[#e6f6f8] dark:bg-cyan-500/15 text-[#00a8bd] dark:text-cyan-400 flex items-center justify-center">
          <LogOut className="w-5 h-5" />
        </div>

        <h3 className="text-base sm:text-lg font-extrabold text-[#0c4a7e] dark:text-white">
          Are you sure you want to log out?
        </h3>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#181c23] py-2.5 text-xs sm:text-sm font-semibold text-[#0c4a7e] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-[#0d5488] hover:bg-[#093e66] py-2.5 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
          >
            Yes, Logout
          </button>
        </div>
      </div>
    </div>
  );
}
