import { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, ShieldCheck, UserRound, X } from 'lucide-react';

const SIGN_IN_METHODS = new Map([['local', 'Email / password'], ['google', 'Google'], ['both', 'Email + Google']]);
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function DashboardAvatar({ user, className }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const avatarUrl = user.avatarUrl;
  const initials = (user.name?.trim() || user.email || '').split(/\s+/).slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase()).join('');

  return (
    <span aria-hidden="true" className={`${className} grid shrink-0 place-items-center overflow-hidden rounded-full bg-slate-900 font-bold text-cyan-200 dark:bg-zinc-800`}>
      {avatarUrl && avatarUrl !== failedUrl ? (
        <img src={avatarUrl} alt="" onError={() => setFailedUrl(avatarUrl)} className="size-full object-cover" />
      ) : initials || <UserRound className="size-1/2" />}
    </span>
  );
}

function formatDateTime(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? dateTimeFormat.format(time) : 'Not available';
}

export default function DashboardProfileDialog({ user, onClose }) {
  const dialogRef = useRef(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function closeDialog() {
    dialogRef.current.close();
    onClose();
  }

  const role = user.role === 'superadmin' ? 'Super Admin' : 'Dashboard Staff';
  const details = [
    ['Phone', user.phone ? [user.phoneCode, user.phone].filter(Boolean).join(' ') : 'Not provided'],
    ['Sign-in method', SIGN_IN_METHODS.get(user.authProvider) || 'Not available'],
    ['Last sign-in', formatDateTime(user.lastLoginAt)],
    ['Joined', formatDateTime(user.createdAt)],
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) closeDialog(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="max-h-[calc(100dvh-2rem-2px)] overflow-y-auto overscroll-contain">
        <header className="flex items-start gap-3 border-b border-slate-200 bg-slate-50 p-4 sm:gap-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <DashboardAvatar user={user} className="size-12 text-base sm:size-14" />
          <div className="min-w-0 flex-1 self-center">
            <h2 id={headingId} className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">{user.name?.trim() || 'My profile'}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/10 px-2 py-0.5 font-semibold text-cyan-800 dark:text-cyan-200">
                <ShieldCheck aria-hidden="true" className="size-3.5" /> {role}
              </span>
              {user.id != null && <span className="text-slate-500 dark:text-zinc-400">Account #{user.id}</span>}
            </div>
          </div>
          <button type="button" onClick={closeDialog} aria-label="Close profile" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-400 dark:hover:bg-zinc-800">
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-4 text-sm sm:p-6">
          <div className="col-span-2 min-w-0 rounded-xl border border-slate-200 px-3.5 py-3 dark:border-zinc-700">
            <dt className="text-xs font-medium text-slate-500 dark:text-zinc-400">Email address</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{user.email}</span>
              {user.emailVerified === true && <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 aria-hidden="true" className="size-3.5" /> Verified</span>}
              {user.emailVerified === false && <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">Unverified</span>}
            </dd>
          </div>
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-medium text-slate-500 dark:text-zinc-400">{label}</dt>
              <dd className="mt-1 font-medium tabular-nums [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  );
}
