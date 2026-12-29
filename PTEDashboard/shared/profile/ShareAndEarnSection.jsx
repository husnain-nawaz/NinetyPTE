import { useRef, useState } from 'react';
import { CalendarDays, Clock3, Copy, Gift, Share2 } from 'lucide-react';
import { REFERRAL_PLAN_DAYS } from '../../../backend/shared/referralRewards.js';
import { LoadingNumber, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { getReferralSignupUrl, readDashboardReferrals } from '../home/dashboardHomeApi';
import { SUBSCRIPTION_PLANS } from '../subscription/buySubscriptionData';

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary disabled:opacity-50';
const panel = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900';

export default function ShareAndEarnSection() {
  const { data: referral, pending, error, refresh } = useStudentLiveData(readDashboardReferrals);
  const url = getReferralSignupUrl(referral?.referralCode);
  const input = useRef(null);
  const [notice, setNotice] = useState('');
  const metrics = [
    ['Premium days remaining', referral?.daysRemaining, Clock3],
    ['Total days earned', referral?.totalDays, CalendarDays],
    ['Days last added', referral?.lastAddedDays, Gift],
  ];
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

  return <div className="space-y-5" aria-busy={pending}>
    <section className={`${panel} space-y-4`} aria-labelledby="referral-link-heading">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-theme-primary/10 text-theme-primary dark:text-theme-dark-accent">
          <Gift aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 id="referral-link-heading" className="text-lg font-bold">Your referral link</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-300">Earn Premium days when a friend signs up with your link and completes their first eligible paid subscription.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-h-11 min-w-0 flex-[1_1_15rem] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 dark:border-zinc-700 dark:bg-zinc-800">
          {pending ? <Shimmer className="h-4 w-52 max-w-full" /> : <input ref={input} readOnly value={url} aria-label="Referral link"
            placeholder="Referral link unavailable" className="w-full min-w-0 bg-transparent text-sm outline-none" />}
        </div>
        <button type="button" onClick={copyLink} disabled={!url} aria-label="Copy referral link" title="Copy link"
          className={`${button} min-w-11 border border-slate-200 px-3 dark:border-zinc-700`}><Copy aria-hidden="true" className="size-4" /></button>
        <button type="button" onClick={shareLink} disabled={!url} className={`${button} bg-theme-primary text-theme-on-primary`}>
          <Share2 aria-hidden="true" className="size-4" />Share link
        </button>
      </div>
      {notice && <p role="status" className="text-sm text-slate-600 dark:text-zinc-300">{notice}</p>}
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Could not refresh referral days.{' '}
        <button type="button" onClick={refresh} className="font-semibold underline">Retry</button>
      </p>}
    </section>

    <div className="grid gap-3 sm:grid-cols-3">
      {metrics.map(([label, value, Icon]) => <section key={label} className={panel}>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-zinc-300">
          <Icon aria-hidden="true" className="size-4 shrink-0" />{label}
        </h2>
        <p className="mt-2 text-2xl font-bold tabular-nums"><LoadingNumber loading={pending} value={value} className="h-5 w-10" /></p>
      </section>)}
    </div>

    <section className={`${panel} space-y-3`} aria-labelledby="referral-rewards-heading">
      <h2 id="referral-rewards-heading" className="text-base font-bold">Premium days by plan</h2>
      <p className="text-sm text-slate-600 dark:text-zinc-300">Days are added automatically after payment is confirmed. They stack and are used after any paid coverage.</p>
      <dl className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {SUBSCRIPTION_PLANS.map(({ id, badge }) => <div key={id} className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-800">
          <dt className="text-xs text-slate-600 dark:text-zinc-300">{badge} plan</dt>
          <dd className="mt-1 text-sm font-bold">+{REFERRAL_PLAN_DAYS[id]} Premium days</dd>
        </div>)}
      </dl>
      {expiry && <p className="text-sm text-slate-600 dark:text-zinc-300">
        {referral.daysRemaining ? 'Current referral days are scheduled through' : 'Your last referral days expired on'} {expiry}.
      </p>}
    </section>
  </div>;
}
