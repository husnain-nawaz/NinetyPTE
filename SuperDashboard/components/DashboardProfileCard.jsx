import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, UserRound, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardToolbarAction from './DashboardToolbarAction';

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

export default function DashboardProfileCard({ user, profileTo, profileActive }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const cardId = useId();
  const headingId = useId();

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false);
    }
    function dismissOnEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  const role = user.role === 'superadmin' ? 'Super Admin' : 'Dashboard Staff';
  const details = [
    ['Phone', user.phone ? [user.phoneCode, user.phone].filter(Boolean).join(' ') : 'Not provided'],
    ['Sign-in method', SIGN_IN_METHODS.get(user.authProvider) || 'Not available'],
    ['Last sign-in', formatDateTime(user.lastLoginAt)],
    ['Joined', formatDateTime(user.createdAt)],
  ];

  return (
    <div ref={wrapperRef} className="inline-flex shrink-0 sm:relative"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <DashboardToolbarAction ref={triggerRef} label="My profile" active={open || profileActive} aria-expanded={open}
        aria-controls={cardId} onClick={() => setOpen((previous) => !previous)}>
        <DashboardAvatar user={user} className="size-6 text-[10px]" />
      </DashboardToolbarAction>
      <section id={cardId} aria-labelledby={headingId} hidden={!open}
        className="absolute top-full right-0 z-40 mt-2 max-h-[calc(100dvh-7rem)] w-[min(21rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <header className="flex items-start gap-3 border-b border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/55">
          <DashboardAvatar user={user} className="size-11 text-sm" />
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="text-base leading-tight font-bold [overflow-wrap:anywhere]">{user.name?.trim() || 'My profile'}</h2>
            <p className="mt-1 text-xs text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">{user.email}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/10 px-2 py-0.5 font-semibold text-cyan-800 dark:text-cyan-200">
                <ShieldCheck aria-hidden="true" className="size-3.5" /> {role}
              </span>
              {user.emailVerified === true && <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 aria-hidden="true" className="size-3.5" /> Email verified</span>}
              {user.emailVerified === false && <span className="font-medium text-slate-600 dark:text-zinc-400">Email unverified</span>}
              {user.id != null && <span className="text-slate-500 dark:text-zinc-400">Account #{user.id}</span>}
            </div>
          </div>
          <button type="button" onClick={close} aria-label="Close profile" className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-400 dark:hover:bg-zinc-800">
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-xs">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-medium text-slate-500 dark:text-zinc-400">{label}</dt>
              <dd className="mt-1 font-medium tabular-nums [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
        {profileTo && <div className="border-t border-slate-200 p-3 dark:border-zinc-800">
          <Link to={profileTo} onClick={close} aria-current={profileActive ? 'page' : undefined}
            className="flex items-center justify-between gap-2 rounded-xl bg-cyan-700 px-3 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 dark:bg-cyan-600 dark:hover:bg-cyan-700">
            View profile <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>}
      </section>
    </div>
  );
}
