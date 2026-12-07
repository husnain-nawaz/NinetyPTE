import { CheckCircle2, Info, Pencil, PlusCircle, Trash2, X, XCircle } from 'lucide-react';
import { dismissToast } from './notificationStore';

const TYPE_STYLES = {
  created: {
    Icon: PlusCircle,
    badgeBg: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
    bar: 'bg-emerald-500',
  },
  updated: {
    Icon: Pencil,
    badgeBg: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30',
    bar: 'bg-cyan-500',
  },
  deleted: {
    Icon: Trash2,
    badgeBg: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
    bar: 'bg-rose-500',
  },
  success: {
    Icon: CheckCircle2,
    badgeBg: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
    bar: 'bg-emerald-500',
  },
  info: {
    Icon: Info,
    badgeBg: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
    bar: 'bg-sky-500',
  },
  error: {
    Icon: XCircle,
    badgeBg: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
    bar: 'bg-rose-500',
  },
};

/**
 * Right-side slide-in toast stack that smoothly fades away after 3 seconds.
 */
export default function SideToastContainer({ toasts = [] }) {
  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Activity notifications"
      className="fixed top-20 right-4 z-[70] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2.5 pointer-events-none"
    >
      {toasts.map((toast) => {
        const meta = TYPE_STYLES[toast.type] || TYPE_STYLES.success;
        const Icon = meta.Icon;

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border border-slate-200 bg-white/95 p-3.5 text-slate-900 shadow-xl backdrop-blur-md transition-all duration-300 ease-out dark:border-zinc-800 dark:bg-[#14171c]/95 dark:text-zinc-100 ${
              toast.closing ? 'translate-x-8 opacity-0 scale-95' : 'translate-x-0 opacity-100 scale-100'
            }`}
          >
            <div className="flex items-start gap-3 pr-5">
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${meta.badgeBg}`}>
                <Icon className="h-4 w-4" />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  {toast.title}
                </p>
                <p className="mt-0.5 text-xs font-semibold leading-snug text-slate-800 dark:text-zinc-100">
                  {toast.message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="absolute top-2.5 right-2.5 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            <span
              className={`block absolute bottom-0 left-0 h-0.5 ${meta.bar}`}
              style={{
                width: '100%',
                transformOrigin: 'left',
                animation: `ninetypte-toast-shrink ${toast.durationMs}ms linear forwards`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
