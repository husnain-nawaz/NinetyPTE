import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MessageSquare, ThumbsUp, Trash2, X } from 'lucide-react';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { Shimmer } from '../../frontend/src/components/common/LoadingSkeleton';
import { notify } from '../../frontend/src/notifications';

/**
 * Right-side slide-over Notifications drawer with All/Unread tabs,
 * single-item delete, Delete All, and Read All controls.
 */
export default function NotificationsDrawer({
  isOpen,
  onClose,
  notifications,
  pending,
  onDeleteOne,
  onDeleteAll,
  onMarkOneRead,
  onReadAll,
}) {
  const [filterTab, setFilterTab] = useState('all');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const closeButtonRef = useRef(null);
  const listRef = useRef(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    if (listRef.current) listRef.current.scrollTop = 0;
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || confirmTarget) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, confirmTarget, onClose]);

  const visibleItems =
    filterTab === 'unread'
      ? notifications.filter((item) => item.unread)
      : notifications;

  return (
    <div
      inert={!isOpen}
      className={`fixed inset-0 z-50 flex justify-end overflow-clip ${
        isOpen ? 'visible' : 'invisible motion-safe:transition-[visibility] motion-safe:duration-300'
      }`}
      role="dialog"
      aria-modal={isOpen || undefined}
      aria-label="Notifications"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`absolute inset-0 bg-slate-900/45 backdrop-blur-[1px] motion-safe:transition-opacity motion-safe:duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <aside
        className={`relative flex h-full w-full max-w-[430px] flex-col bg-white shadow-2xl sm:max-w-[460px] dark:border-l dark:border-zinc-800 dark:bg-[#14171c] dark:text-zinc-100 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between px-6 pt-5 pb-3.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#47d1c6]">
            Notifications
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close notifications drawer"
            className="w-6 h-6 rounded-full bg-[#47d1c6] hover:bg-[#32bfb4] text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 pb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`rounded-full px-4 py-1 text-xs font-semibold border transition cursor-pointer ${
                filterTab === 'all'
                  ? 'bg-[#47d1c6] border-[#47d1c6] text-white'
                  : 'bg-white border-[#47d1c6] text-[#47d1c6] hover:bg-teal-50/50'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('unread')}
              className={`rounded-full px-4 py-1 text-xs font-semibold border transition cursor-pointer ${
                filterTab === 'unread'
                  ? 'bg-[#47d1c6] border-[#47d1c6] text-white'
                  : 'bg-white border-[#47d1c6] text-[#47d1c6] hover:bg-teal-50/50'
              }`}
            >
              Unread
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmTarget({ mode: 'all' })}
              disabled={notifications.length === 0}
              className="rounded-full border border-rose-500 text-rose-500 hover:bg-rose-50 px-3.5 py-1 text-xs font-semibold transition disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Delete All
            </button>
            <button
              type="button"
              onClick={onReadAll}
              disabled={notifications.every((n) => !n.unread)}
              className="rounded-full border border-slate-600 text-slate-700 hover:bg-slate-50 px-3.5 py-1 text-xs font-semibold transition disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Read All
            </button>
          </div>
        </div>

        <div ref={listRef} aria-busy={pending} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-4">
          {pending && (
            <div className="-mx-2 flex items-start justify-between gap-3 rounded-xl p-2">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Shimmer className="size-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                  <Shimmer className="h-3 w-3/5" />
                  <Shimmer className="h-3 w-full" />
                  <Shimmer className="h-2.5 w-20" />
                </div>
              </div>
              <div className="p-1.5"><Shimmer className="size-4" /></div>
            </div>
          )}
          {visibleItems.length > 0 ? (
            visibleItems.map((item) => (
              <div
                key={item.id}
                onClick={() => onMarkOneRead(item.id)}
                className={`group rounded-xl p-2 -mx-2 transition flex items-start justify-between gap-3 cursor-pointer ${
                  item.unread ? 'hover:bg-slate-50' : 'opacity-80 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-700 text-white font-extrabold text-xs flex items-center justify-center shrink-0 border border-emerald-200 shadow-2xs">
                    {item.avatarInitials}
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`text-xs sm:text-[13px] leading-snug ${
                        item.unread
                          ? 'font-semibold text-slate-900'
                          : 'font-medium text-slate-700'
                      }`}
                    >
                      {item.title}
                    </p>
                    {item.refTag && (
                      <p className="text-[11px] font-bold text-[#eb8c44]">{item.refTag}</p>
                    )}
                    {item.message && (
                      <p
                        className={`whitespace-pre-wrap wrap-anywhere text-xs leading-snug ${
                          item.unread
                            ? 'font-bold text-slate-900'
                            : 'font-normal text-slate-500'
                        }`}
                      >
                        {item.message}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400 pt-0.5">{item.date}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {item.kind === 'reply' && (
                    <MessageSquare className="w-4 h-4 text-slate-400" />
                  )}
                  {item.kind === 'alert-chat' && (
                    <MessageSquare className="w-4 h-4 text-[#eb8c44]" />
                  )}
                  {item.kind === 'like' && (
                    <ThumbsUp className="w-4 h-4 text-[#47d1c6]" />
                  )}
                  <button
                    type="button"
                    aria-label={`Delete notification: ${item.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmTarget({ mode: 'one', item });
                    }}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          ) : !pending && (
            <div className="py-16 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-500">
                {filterTab === 'unread' ? 'No unread notifications' : 'No notifications'}
              </p>
              <p className="text-xs text-slate-400">
                You&apos;re all caught up on portal alerts.
              </p>
            </div>
          )}
        </div>
      </aside>

      <ConfirmDeleteModal
        open={isOpen && Boolean(confirmTarget)}
        title={confirmTarget?.mode === 'all' ? 'Delete All Notifications?' : 'Delete Notification?'}
        message={
          confirmTarget?.mode === 'all'
            ? 'Are you sure you want to delete all notifications from your inbox?'
            : 'Are you sure you want to delete this notification?'
        }
        itemLabel={confirmTarget?.item?.title || ''}
        confirmLabel={confirmTarget?.mode === 'all' ? 'Yes, Delete All' : 'Yes, Delete'}
        busy={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={async () => {
          if (!confirmTarget || deleting) return;
          setDeleting(true);
          try {
            if (confirmTarget.mode === 'all') {
              if (await onDeleteAll?.() === false) return;
              notify.deleted('Deleted all notifications.');
            } else if (confirmTarget.item?.id) {
              if (await onDeleteOne?.(confirmTarget.item.id) === false) return;
              notify.deleted(`Deleted notification "${confirmTarget.item.title}".`);
            }
            setConfirmTarget(null);
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
