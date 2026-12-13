import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Pencil,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import {
  clearLocalAdminActivity,
  removeAdminActivity,
} from '../../frontend/src/notifications';

const PAGE_SIZE = 10;
const TYPE_META = {
  created: { Icon: PlusCircle, label: 'Created', badge: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
  updated: { Icon: Pencil, label: 'Updated', badge: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30' },
  deleted: { Icon: Trash2, label: 'Deleted', badge: 'bg-rose-500/15 text-rose-500 border-rose-500/30' },
  success: { Icon: CheckCheck, label: 'Saved', badge: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
  error: { Icon: Info, label: 'Alert', badge: 'bg-rose-500/15 text-rose-500 border-rose-500/30' },
  info: { Icon: Info, label: 'Activity', badge: 'bg-sky-500/15 text-sky-500 border-sky-500/30' },
};

function formatTimeAgo(isoString) {
  if (!isoString) return 'Recent';
  const ts = new Date(isoString).getTime();
  if (!Number.isFinite(ts)) return 'Recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

/**
 * Right-side 20%-width Super Admin Notifications drawer storing admin create/update/delete activity
 * capped at strictly 10 items per page with clean pagination and delete confirmation.
 */
export default function SuperAdminNotificationsSidebar({
  isOpen,
  darkMode,
  notifications = [],
  lastReadAt = 0,
  onClose,
  onMarkAllRead,
  onDeleteNotification,
  onClearAllNotifications,
}) {
  const [page, setPage] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const closeButtonRef = useRef(null);

  const totalCount = notifications.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const visibleItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return notifications.slice(start, start + PAGE_SIZE);
  }, [notifications, safePage]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || confirmDelete) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, confirmDelete, onClose]);

  if (!isOpen) return null;

  const startNum = totalCount === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endNum = Math.min(totalCount, safePage * PAGE_SIZE);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Super Admin Notifications"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className={`h-full w-[88vw] sm:w-[320px] lg:w-[20%] lg:min-w-[270px] border-l shadow-2xl flex flex-col transition-transform ${
          darkMode
            ? 'border-zinc-800 bg-[#0d0f12] text-zinc-100'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        {/* Drawer Header */}
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3.5 ${
            darkMode ? 'border-zinc-800' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-cyan-500 shrink-0" />
            <h2 className="text-sm font-black truncate">Notifications</h2>
            {totalCount > 0 && (
              <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-500">
                {totalCount}
              </span>
            )}
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close notifications sidebar"
            className={`rounded-lg p-1.5 cursor-pointer ${
              darkMode ? 'text-zinc-400 hover:bg-zinc-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Strip */}
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2 text-[11px] ${
            darkMode ? 'border-zinc-800 bg-[#14171c]' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <button
            type="button"
            disabled={totalCount === 0}
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 font-bold text-cyan-500 hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark read</span>
          </button>

          <button
            type="button"
            disabled={totalCount === 0}
            onClick={() => setConfirmDelete({ mode: 'all' })}
            className="inline-flex items-center gap-1 font-bold text-rose-500 hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear all</span>
          </button>
        </div>

        {/* Notification List (Max 10 per page) */}
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3">
          {visibleItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-12 space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 text-cyan-500 flex items-center justify-center">
                <Bell className="w-5 h-5" />
              </div>
              <p className={`text-xs font-bold ${darkMode ? 'text-zinc-200' : 'text-slate-700'}`}>
                No activity recorded yet
              </p>
              <p className={`text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                Every create, update, theme, promo, or delete action appears here automatically.
              </p>
            </div>
          ) : (
            visibleItems.map((item) => {
              const meta = TYPE_META[item.type] || TYPE_META.info;
              const Icon = meta.Icon;
              const ts = new Date(item.createdAt).getTime();
              const isUnread = Number.isFinite(ts) && ts > lastReadAt;

              return (
                <div
                  key={item.id}
                  className={`relative rounded-xl border p-3 transition ${
                    isUnread
                      ? darkMode
                        ? 'border-cyan-500/35 bg-cyan-500/5'
                        : 'border-cyan-200 bg-cyan-50/40'
                      : darkMode
                        ? 'border-zinc-800 bg-[#14171c]'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>
                        <Icon className="w-2.5 h-2.5 shrink-0" />
                        <span>{item.title || meta.label}</span>
                      </span>
                      {isUnread && <span className="h-1.5 w-1.5 rounded-full bg-cyan-500 shrink-0" />}
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ mode: 'one', item })}
                      aria-label={`Delete notification: ${item.message}`}
                      className={`p-1 rounded-md text-slate-400 hover:text-rose-500 cursor-pointer shrink-0 ${
                        darkMode ? 'hover:bg-zinc-800' : 'hover:bg-rose-50'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <p className={`mt-1.5 text-xs font-semibold leading-snug break-words ${darkMode ? 'text-zinc-100' : 'text-slate-800'}`}>
                    {item.message}
                  </p>

                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span className="truncate font-medium">{item.section || 'Admin'}</span>
                    <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                      <Clock className="w-2.5 h-2.5" />
                      {formatTimeAgo(item.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Strict 10-per-page Pagination Footer */}
        {totalCount > 0 && (
          <div
            className={`shrink-0 space-y-2 border-t px-3 py-2.5 ${
              darkMode ? 'border-zinc-800 bg-[#14171c]' : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
              <span>
                Showing {startNum}–{endNum} of {totalCount}
              </span>
              <span>
                Page {safePage} / {totalPages}
              </span>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    darkMode ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400' : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400'
                  }`}
                >
                  <ChevronLeft className="w-3 h-3" />
                  <span>Prev</span>
                </button>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                    .slice(Math.max(0, safePage - 3), Math.max(0, safePage - 3) + 5)
                    .map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setPage(pageNum)}
                        className={`h-6 min-w-6 rounded-md px-1.5 text-[11px] font-bold cursor-pointer ${
                          pageNum === safePage
                            ? 'bg-cyan-500 text-white'
                            : darkMode
                              ? 'text-zinc-300 hover:bg-zinc-800'
                              : 'text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    darkMode ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400' : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400'
                  }`}
                >
                  <span>Next</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      <ConfirmDeleteModal
        open={Boolean(confirmDelete)}
        title={confirmDelete?.mode === 'all' ? 'Clear All Notifications?' : 'Delete Notification?'}
        message={
          confirmDelete?.mode === 'all'
            ? 'Are you sure you want to clear all activity notifications from this sidebar?'
            : 'Are you sure you want to delete this notification entry?'
        }
        itemLabel={confirmDelete?.item?.message || ''}
        confirmLabel={confirmDelete?.mode === 'all' ? 'Yes, Clear All' : 'Yes, Delete'}
        darkMode={darkMode}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete?.mode === 'all') {
            clearLocalAdminActivity();
            onClearAllNotifications?.();
          } else if (confirmDelete?.item) {
            if (confirmDelete.item.source === 'live') removeAdminActivity(confirmDelete.item.id);
            onDeleteNotification?.(confirmDelete.item.id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
