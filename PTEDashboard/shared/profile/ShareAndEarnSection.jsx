import { useRef, useState } from 'react';
import { CalendarDays, Check, Clock3, Copy, Crown, Gift, Link2, Share2, UserRoundPlus } from 'lucide-react';
import { REFERRAL_PLAN_DAYS } from '../../../backend/shared/referralRewards.js';
import { LoadingNumber, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { getReferralSignupUrl, readDashboardReferrals } from '../home/dashboardHomeApi';
import { SUBSCRIPTION_PLANS } from '../subscription/buySubscriptionData';

const panel = 'min-w-0 rounded-3xl border border-slate-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900';
const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-default disabled:opacity-50';
const steps = [
  { title: 'Share your link', detail: 'Send your personal signup link to a friend.', Icon: Link2 },
  { title: 'They join and subscribe', detail: 'Their first eligible paid plan unlocks your reward.', Icon: UserRoundPlus },
  { title: 'Enjoy extra Premium days', detail: 'New days stack and are used after any paid coverage.', Icon: Gift },
];

export default function ShareAndEarnSection() {
  const { data: referral, pending, error, refresh } = useStudentLiveData(readDashboardReferrals);
  const url = getReferralSignupUrl(referral?.referralCode);
  const input = useRef(null);
  const [notice, setNotice] = useState('');
  const copied = notice === 'Referral link copied.';
  const expiry = referral?.expiresAt && new Date(referral.expiresAt).toLocaleDateString(undefined, { dateStyle: 'medium' });

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Referral link copied.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setNotice('Use your device’s Copy command to copy the selected link.');
    }
  }

  async function shareLink() {
    if (!navigator.share) return copyLink();
    try {
      await navigator.share({ title: 'Join NinetyPTE', url });
    } catch (failure) {
      if (failure.name !== 'AbortError') await copyLink();
    }
  }

  return <div className="@container space-y-5 text-slate-900 dark:text-zinc-100" aria-busy={pending}>
    <section aria-labelledby="referral-link-heading"
      className={`${panel} grid gap-2 overflow-hidden bg-linear-to-br from-white to-indigo-50/70 shadow-sm dark:from-[#1d192b] dark:to-zinc-900 @min-[43rem]:grid-cols-[minmax(0,1.23fr)_minmax(0,1fr)]`}>
      <div className="min-w-0 space-y-5 px-5 pt-6 pb-3 sm:px-7 sm:pt-7 @min-[43rem]:pb-7">
        <div className="space-y-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-200">
            <Gift aria-hidden="true" className="size-5" />
          </div>
          <h2 id="referral-link-heading" className="text-[clamp(1.65rem,4vw,2.35rem)] leading-[1.12] font-extrabold tracking-tight">
            Invite friends.<br /><span className="text-indigo-700 dark:text-indigo-200">Earn Premium days.</span>
          </h2>
          <p className="max-w-90 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">Share your signup link and earn extra time when a friend completes their first eligible paid plan.</p>
        </div>

        <div className="space-y-2">
          <label htmlFor="student-referral-link" className="text-xs font-bold text-slate-700 dark:text-zinc-200">Your referral link</label>
          <div className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl border border-indigo-100 bg-white py-1 pr-1 pl-3 dark:border-indigo-300/20 dark:bg-zinc-950">
            <Link2 aria-hidden="true" className="size-4 shrink-0 text-indigo-500 dark:text-indigo-300" />
            <div className="min-w-0 flex-1">
              {pending ? <Shimmer className="h-4 w-48 max-w-full" /> : <input id="student-referral-link" ref={input}
                readOnly value={url} title={url || undefined} aria-label="Referral link" onFocus={(event) => event.currentTarget.select()}
                placeholder="Referral link unavailable" className="w-full min-w-0 truncate rounded-sm bg-transparent py-2 text-sm font-medium text-slate-700 focus:text-clip focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-100" />}
            </div>
            <button type="button" onClick={copyLink} disabled={!url} aria-label="Copy referral link" title="Copy referral link"
              className={`${button} min-w-11 shrink-0 bg-indigo-50 px-2.5 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-400/15 dark:text-indigo-200 dark:hover:bg-indigo-400/25`}>
              {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
              <span className="hidden @min-[32rem]:inline">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={shareLink} disabled={!url}
            className={`${button} min-h-12 w-full bg-indigo-800 px-5 text-white hover:bg-indigo-900 sm:w-auto dark:bg-indigo-300 dark:text-indigo-950 dark:hover:bg-indigo-200`}>
            <Share2 aria-hidden="true" className="size-4" />Share referral link
          </button>
          {notice && <p role="status" className="text-xs text-slate-600 dark:text-zinc-300">{notice}</p>}
          {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">Could not refresh referral days.{' '}
            <button type="button" onClick={refresh} className="font-bold underline">Retry</button>
          </p>}
        </div>
      </div>

      <div className="relative isolate m-3 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 overflow-hidden rounded-2xl bg-[#211a52] bg-linear-to-br from-[#171439] via-[#29215c] to-[#4a3286] p-4 text-white sm:m-4 @min-[43rem]:ml-0 @min-[43rem]:grid-cols-1 @min-[43rem]:gap-0">
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full border border-white/10 bg-violet-300/10 ring-24 ring-white/5" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-18 size-52 rounded-full border border-white/10 ring-16 ring-white/5" />
        <div className="relative z-1 min-w-0 rounded-xl border border-white/15 bg-[#1c1746]/95 p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-3">
            <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-[#f2d78c] @min-[35rem]:grid">
              <Crown aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h3 className="text-xs font-semibold text-indigo-100 sm:text-sm">Premium days remaining</h3>
              <p className="mt-0.5 text-3xl leading-none font-extrabold tabular-nums sm:text-4xl">
                <LoadingNumber loading={pending} value={referral?.daysRemaining} className="h-6 w-10" />
              </p>
            </div>
          </div>
          {expiry && <p className="mt-2 text-xs leading-relaxed text-indigo-100">{referral.daysRemaining ? 'Scheduled through' : 'Last reward expired'} {expiry}.</p>}
        </div>
        <img src="/images/dashboard-referral-invitation.webp" alt="" width="440" height="440" decoding="async"
          className="pointer-events-none relative w-22 select-none object-contain drop-shadow-[0_16px_20px_rgba(10,8,35,0.4)] sm:w-32 @min-[43rem]:order-first @min-[43rem]:mx-auto @min-[43rem]:w-44 @min-[55rem]:w-52" />
      </div>
    </section>

    <div className="grid gap-4 @min-[43rem]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <section className={`${panel} space-y-3 p-5 sm:p-6`} aria-labelledby="referral-activity-heading">
        <h2 id="referral-activity-heading" className="text-base font-bold">Reward activity</h2>
        <dl className="grid grid-cols-2 gap-2.5">
          {[
            { label: 'Total days earned', value: referral?.totalDays, Icon: CalendarDays },
            { label: 'Days last added', value: referral?.lastAddedDays, Icon: Clock3 },
          ].map(({ label, value, Icon }) => <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-800">
            <dt className="flex items-center gap-1.5 text-xs leading-snug font-semibold text-slate-600 dark:text-zinc-300">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-indigo-600 dark:text-indigo-300" />{label}
            </dt>
            <dd className="mt-2 text-2xl leading-none font-extrabold tabular-nums"><LoadingNumber loading={pending} value={value} className="h-5 w-9" /></dd>
          </div>)}
        </dl>
      </section>

      <section className={`${panel} space-y-3 p-5 sm:p-6`} aria-labelledby="referral-rewards-heading">
        <h2 id="referral-rewards-heading" className="text-base font-bold">Premium days by plan</h2>
        <dl className="grid grid-cols-2 gap-2.5 @min-[57rem]:grid-cols-4">
          {SUBSCRIPTION_PLANS.map(({ id, badge }) => <div key={id} className="rounded-xl border border-indigo-100/80 bg-indigo-50/70 p-3 dark:border-indigo-300/15 dark:bg-indigo-300/10">
            <dt className="text-xs text-slate-600 dark:text-zinc-300">{badge} plan</dt>
            <dd className="mt-1 text-sm font-extrabold whitespace-nowrap text-indigo-800 dark:text-indigo-200">+{REFERRAL_PLAN_DAYS[id]} days</dd>
          </div>)}
        </dl>
      </section>
    </div>

    <section className={`${panel} space-y-4 p-5 sm:p-6`} aria-labelledby="referral-steps-heading">
      <h2 id="referral-steps-heading" className="text-base font-bold">How it works</h2>
      <ol className="grid gap-4 @min-[43rem]:grid-cols-3">
        {steps.map(({ title, detail, Icon }) => <li key={title} className="flex gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-200">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <div><p className="text-sm font-bold">{title}</p><p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">{detail}</p></div>
        </li>)}
      </ol>
    </section>
  </div>;
}
