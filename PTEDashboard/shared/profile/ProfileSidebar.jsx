import { Link } from 'react-router-dom';
import {
  Bell,
  ChevronRight,
  ClipboardList,
  FilePenLine,
  Gift,
  History,
  LogOut,
  Settings,
  Ticket,
  Trash2,
  User,
} from 'lucide-react';

const SIDEBAR_ITEMS = [
  { id: 'my-profile', label: 'Profile Details', to: '/v1/profile/my-profile', Icon: User },
  { id: 'notification', label: 'Notification', to: '/v1/profile/notification', Icon: Bell },
  { id: 'plan-info', label: 'Plan Information', to: '/v1/profile/plan-info', Icon: ClipboardList },
  { id: 'payment-history', label: 'Payment History', to: '/v1/profile/payment-history', Icon: History },
  { id: 'vouchers', label: 'My Vouchers', to: '/v1/profile/vouchers', Icon: Ticket },
  { id: 'share-and-earn', label: 'Share and Earn', to: '/v1/profile/share-and-earn', Icon: Gift },
  { id: 'settings', label: 'Settings', to: '/v1/profile/settings', Icon: Settings },
  { id: 'reset', label: 'Reset Learning History', to: '/v1/profile/reset', Icon: FilePenLine },
  { id: 'delete', label: 'Delete Profile', to: '/v1/profile/delete', Icon: Trash2 },
];

/**
 * Left vertical sidebar for all student profile & account subpages.
 */
export default function ProfileSidebar({ activeSection, onOpenLogout }) {
  return (
    <aside className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs dark:group-data-[voucher-profile]:border-zinc-800 dark:group-data-[voucher-profile]:bg-zinc-900">
      <nav aria-label="Profile navigation" className="divide-y divide-slate-100 dark:group-data-[voucher-profile]:divide-zinc-800">
        {SIDEBAR_ITEMS.map(({ id, label, to, Icon }) => {
          const isActive = activeSection === id;
          return (
            <Link
              key={id}
              to={to}
              className={`flex items-center justify-between px-3 py-3.5 text-xs sm:text-[13px] transition rounded-lg ${
                isActive
                  ? 'bg-[#f1fbfc] font-bold text-[#007f8d] dark:group-data-[voucher-profile]:bg-sky-400/10 dark:group-data-[voucher-profile]:text-sky-200'
                  : 'font-medium text-slate-600 hover:bg-slate-50/70 hover:text-[#0c4a7e] dark:group-data-[voucher-profile]:text-zinc-300 dark:group-data-[voucher-profile]:hover:bg-zinc-800'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onOpenLogout}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-3.5 text-xs font-medium text-slate-600 transition hover:bg-rose-50/60 hover:text-rose-600 sm:text-[13px] dark:group-data-[voucher-profile]:text-zinc-300 dark:group-data-[voucher-profile]:hover:bg-rose-500/10"
        >
          <span className="flex items-center gap-3">
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
        </button>
      </nav>
    </aside>
  );
}
