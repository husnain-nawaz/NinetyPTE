import { ShieldCheck } from 'lucide-react';
import { isPortalRestricted } from '../../backend/shared/accountAccess.js';

export const PROVIDER_LABELS = new Map([
  ['local', 'Email'],
  ['google', 'Google'],
  ['both', 'Email + Google'],
]);

export function formatDateTime(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Never';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(name = '', email = '') {
  const clean = String(name || '').trim();
  if (clean) {
    const parts = clean.split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() || '').join('') || 'U';
  }
  return String(email || 'U')[0]?.toUpperCase() || 'U';
}

export function UserAvatar({ account, className }) {
  return account.avatarUrl ? (
    <img src={account.avatarUrl} alt="" className={`${className} shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-zinc-700`} />
  ) : (
    <span aria-hidden="true" className={`${className} grid shrink-0 place-items-center rounded-full bg-cyan-500/15 font-bold text-cyan-700 dark:text-cyan-300`}>
      {getInitials(account.name, account.email)}
    </span>
  );
}

export function UserRoleBadge({ role, isStaff }) {
  const isAdmin = role === 'superadmin';
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
      isAdmin
        ? 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200'
        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    }`}>
      {isAdmin && <ShieldCheck aria-hidden="true" className="size-3" />}
      {isAdmin ? 'Administrator' : isStaff ? 'Staff' : 'Student'}
    </span>
  );
}

export function ModerationBadges({ state }) {
  if (!state) return null;
  const restricted = isPortalRestricted(state, 'student') || isPortalRestricted(state, 'dashboard');
  if (!state.deletedAt && !state.flaggedAt && !restricted) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold">
      {state.deletedAt ? <span className="text-rose-700 dark:text-rose-300">Deleted</span> : (
        <>
          {state.flaggedAt && <span className="text-amber-700 dark:text-amber-300">Flagged</span>}
          {restricted && <span className="text-rose-700 dark:text-rose-300">Restricted</span>}
        </>
      )}
    </div>
  );
}

const planStyles = {
  active: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  scheduled: 'bg-cyan-500/10 text-cyan-800 dark:text-cyan-300',
  expired: 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
  cancelled: 'bg-rose-500/10 text-rose-800 dark:text-rose-300',
};

export function PlanBadge({ plan }) {
  const status = plan?.status || 'unavailable';
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${planStyles[status] || 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'}`}>
      {status}
    </span>
  );
}
