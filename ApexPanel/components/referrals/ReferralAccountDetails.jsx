import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Copy, X } from 'lucide-react';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { getReferralSignupUrl } from '../../../PTEDashboard/shared/home/dashboardHomeApi';
import { apiRequest } from '../../services/adminApiRequest';
import { formatAmount } from '../payments/paymentDisplay';
import { promotionPanel, promotionPrimary, promotionSecondary } from '../promotions/PromotionEditorLayout';
import { AccountIdentity, AccountPreviewButton, ReferralSearch, ReferralTable, accessLabel, cell, muted,
  referralApi, referralDate, referralPageUrl, rewardLabel, useReferralRecords } from './referralRecords';

const tabs = [['invites', 'Invited accounts'], ['rewards', 'Reward history'], ['payments', 'Payments'], ['plans', 'Plan history']];
const icon = `${promotionSecondary} min-h-11 min-w-11 px-2`;

function Detail({ label, children }) {
  return <div className="min-w-0">
    <dt className={`text-xs font-semibold ${muted}`}>{label}</dt>
    <dd className="mt-1 text-sm font-semibold wrap-anywhere">{children ?? '—'}</dd>
  </div>;
}

function AccountSummary({ account }) {
  const input = useRef(null);
  const [notice, setNotice] = useState('');
  const link = getReferralSignupUrl(account.referralCode);
  const access = account.subscription;
  const paid = account.paidSubscription;
  const latest = account.latestPlan;
  const { referral } = account;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setNotice('Referral link copied.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setNotice('Use your device’s Copy command to copy the selected link.');
    }
  }

  return <div className="grid gap-3 lg:grid-cols-2">
    <section className={`${promotionPanel} space-y-3 p-4`} aria-label="Account identity and referral link">
      <AccountIdentity account={account} />
      <dl className="grid grid-cols-2 gap-3">
        <Detail label="Signed up">{referralDate(account.signedUpAt)}</Detail>
        <Detail label="Last sign-in">{referralDate(account.lastLoginAt)}</Detail>
        <Detail label="Phone">{account.phone ? [account.phoneCode, account.phone].filter(Boolean).join(' ') : null}</Detail>
        <Detail label="Auth provider">{account.authProvider}</Detail>
        <Detail label="Referred by">{account.referredBy ? <Link className="text-theme-secondary underline dark:text-theme-dark-accent"
          to={referralPageUrl(account.referredBy.id)}>{account.referredBy.name} · #{account.referredBy.id}</Link> : account.referrerId ? `Account #${account.referrerId}` : null}</Detail>
        <Detail label="Signup referral code">{account.signupReferralCode}</Detail>
      </dl>
      {link && <div className="space-y-2">
        <div className="flex gap-2">
          <input ref={input} readOnly value={link} aria-label="Account referral link" className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs dark:border-zinc-700 dark:bg-zinc-800" />
          <button type="button" aria-label="Copy account referral link" title="Copy link" className={icon} onClick={copyLink}><Copy aria-hidden="true" className="size-4" /></button>
        </div>
        {notice && <p role="status" className={`text-xs ${muted}`}>{notice}</p>}
      </div>}
    </section>
    <section className={`${promotionPanel} space-y-3 p-4`} aria-label="Premium access and reward balance">
      <h3 className="text-base font-bold">{accessLabel(access)}</h3>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Detail label="Premium ends">{referralDate(access?.expiresAt)}</Detail>
        <Detail label="Current paid term ends">{referralDate(paid?.expiresAt)}</Detail>
        <Detail label="Latest plan">{latest?.planName}</Detail>
        <Detail label="Latest plan started">{referralDate(latest?.startsAt)}</Detail>
        <Detail label="Latest plan ends">{referralDate(latest?.expiresAt)}</Detail>
        <Detail label="Latest payment confirmed">{referralDate(latest?.paidAt)}</Detail>
        <Detail label="Invited accounts">{account.totalInvited}</Detail>
        <Detail label="Paid conversions">{account.converted}</Detail>
        <Detail label="Referral status">{rewardLabel[referral.status]}</Detail>
        <Detail label="Days earned">{referral.totalDays}</Detail>
        <Detail label="Days remaining">{referral.daysRemaining}</Detail>
        <Detail label="Referral days expire">{referralDate(referral.expiresAt)}</Detail>
      </dl>
    </section>
  </div>;
}

function Invitees({ accountId, onPreview }) {
  const [filters, setFilters] = useState({});
  const records = useReferralRecords(`${referralApi}/${accountId}/invites`, filters);
  return <>
    <ReferralSearch filters={filters} onChange={setFilters} label="Search invited accounts" placeholder="Name, email, account ID or referral code" />
    <ReferralTable title="Invited accounts" columns={['Account', 'Joined using', 'Latest paid plan', 'Current access', 'Reward', 'Preview']}
      records={records} empty="No invited accounts match these filters.">
      {(account) => <tr key={account.id}>
        <td className={cell}><AccountIdentity account={account} detailsTo={referralPageUrl(account.id)} /></td>
        <td className={cell}><p className="font-mono text-xs">{account.signupReferralCode}</p><p className={`text-xs ${muted}`}>{referralDate(account.signedUpAt)}</p></td>
        <td className={cell}>{account.latestPayment ? <><p className="font-semibold">{account.latestPayment.planName}</p>
          <p className={`text-xs ${muted}`}>#{account.latestPayment.id} · {referralDate(account.latestPayment.paidAt)}</p>
          <p className={`text-xs ${muted}`}>{account.paidOrders} paid {account.paidOrders === 1 ? 'order' : 'orders'}</p></> : account.converted ? 'Converted' : 'No paid purchase'}</td>
        <td className={cell}><p className="font-semibold">{accessLabel(account.subscription)}</p>
          {account.subscription && <p className={`text-xs ${muted}`}>Until {referralDate(account.subscription.expiresAt)}</p>}</td>
        <td className={cell}>{account.award ? <><p className="font-semibold">+{account.award.days} days</p>
          <p className={`text-xs ${muted}`}>{rewardLabel[account.award.status]} · {account.award.daysRemaining} left</p></> : '—'}</td>
        <td className={cell}><AccountPreviewButton account={account} onClick={() => onPreview(account.id)} /></td>
      </tr>}
    </ReferralTable>
  </>;
}

function Rewards({ accountId }) {
  const records = useReferralRecords(`${referralApi}/${accountId}/rewards`);
  return <ReferralTable title="Reward history" columns={['Invited account', 'Purchase', 'Days', 'Awarded', 'Reward period', 'Status']}
    records={records} empty="No Premium days have been awarded to this account.">
    {(reward) => <tr key={reward.id}>
      <td className={cell}>{reward.invitee ? <AccountIdentity account={reward.invitee} detailsTo={referralPageUrl(reward.invitee.id)} />
        : reward.referredId ? `Account #${reward.referredId}` : 'Removed account'}</td>
      <td className={cell}><p className="font-semibold">{reward.planName}</p>
        <p className={`text-xs ${muted}`}>Payment #{reward.paymentId} · {reward.referralCode}</p>
        {reward.receiptReference && <p className={`text-xs ${muted}`}>Receipt {reward.receiptReference}</p>}</td>
      <td className={cell}>+{reward.days} · {reward.daysRemaining} left</td><td className={cell}>{referralDate(reward.awardedAt)}</td>
      <td className={cell}><p>{referralDate(reward.startsAt)}</p><p className={`text-xs ${muted}`}>Ends {referralDate(reward.expiresAt)}</p></td>
      <td className={cell}>{rewardLabel[reward.status]}</td>
    </tr>}
  </ReferralTable>;
}

function Payments({ accountId }) {
  const records = useReferralRecords(`${referralApi}/${accountId}/payments`);
  return <ReferralTable title="Payment history" columns={['Payment', 'Plan', 'Amount', 'Status', 'Ordered', 'Confirmed', 'Receipt']}
    records={records} empty="No payment orders for this account.">
    {(payment) => <tr key={payment.id}>
      <td className={`${cell} font-mono`}>#{payment.id}</td><td className={cell}>{payment.planName}</td>
      <td className={cell}>{formatAmount(payment.amount, payment.currency)}</td>
      <td className={`${cell} capitalize`}>{payment.status}{payment.archivedAt && <p className={`text-xs ${muted}`}>Archived</p>}</td>
      <td className={cell}>{referralDate(payment.orderedAt)}</td>
      <td className={cell}>{referralDate(payment.paidAt)}{payment.confirmedBy && <p className={`text-xs ${muted}`}>By #{payment.confirmedBy}</p>}</td>
      <td className={`${cell} wrap-anywhere`}>{payment.receiptReference ?? '—'}</td>
    </tr>}
  </ReferralTable>;
}

function PlanHistory({ subscriptions }) {
  return <ReferralTable title="Plan history" columns={['Plan', 'Subscription', 'Payment', 'Starts', 'Ends', 'Status']}
    records={{ items: subscriptions }} empty="No paid or complimentary plan terms on record.">
    {(term) => <tr key={term.id}>
      <td className={`${cell} font-semibold`}>{term.planName}</td><td className={`${cell} font-mono`}>#{term.id}</td>
      <td className={cell}>{term.paymentId ? `#${term.paymentId}` : '—'}{term.amountPaid != null &&
        <p className={`text-xs ${muted}`}>{formatAmount(term.amountPaid, term.currency)}</p>}</td>
      <td className={cell}>{referralDate(term.startsAt)}</td><td className={cell}>{referralDate(term.expiresAt)}</td>
      <td className={`${cell} capitalize`}>{term.status !== 'active' ? term.status : new Date(term.expiresAt).getTime() <= Date.now()
        ? 'expired' : new Date(term.startsAt).getTime() > Date.now() ? 'scheduled' : 'active'}</td>
    </tr>}
  </ReferralTable>;
}

function ReferralAccountContent({ accountId, tab, onTabChange, onPreview }) {
  const [response, setResponse] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const current = response?.id === accountId && response.attempt === attempt ? response : null;
  const account = current?.account;

  useEffect(() => {
    const request = new AbortController();
    apiRequest(`${referralApi}/${encodeURIComponent(accountId)}`, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResponse({ id: accountId, attempt, account: data });
    }, (error) => {
      if (!request.signal.aborted) setResponse({ id: accountId, attempt, error: error.message });
    });
    return () => request.abort();
  }, [accountId, attempt]);

  if (!current) return <div role="status" aria-label="Loading referral details" className="grid gap-3 sm:grid-cols-2">
    <Shimmer className="h-44 w-full" /><Shimmer className="h-44 w-full" />
  </div>;
  if (current.error) return <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
    {current.error}<button type="button" className={promotionSecondary} onClick={() => setAttempt(attempt + 1)}>Retry</button>
  </div>;

  return <>
    <AccountSummary key={accountId} account={account} />
    <section className={`${promotionPanel} overflow-hidden`} aria-label="Referral account records">
      <div role="group" aria-label="Account record view" className="flex flex-wrap gap-2 border-b border-slate-200 p-3 dark:border-zinc-800">
        {tabs.map(([id, label]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => onTabChange(id)}
          className={`${promotionSecondary} aria-pressed:border-theme-primary aria-pressed:bg-theme-primary/10`}>{label}</button>)}
      </div>
      {tab === 'invites' && <Invitees key={accountId} accountId={accountId} onPreview={onPreview} />}
      {tab === 'rewards' && <Rewards key={accountId} accountId={accountId} />}
      {tab === 'payments' && <Payments key={accountId} accountId={accountId} />}
      {tab === 'plans' && <PlanHistory subscriptions={account.subscriptions} />}
    </section>
  </>;
}

export function ReferralDetailsPage({ accountId, requestedTab, onPreview }) {
  const navigate = useNavigate();
  const page = useRef(null);
  const heading = useRef(null);
  const headingId = useId();
  const tab = tabs.some(([id]) => id === requestedTab) ? requestedTab : 'invites';

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    page.current?.scrollIntoView({ block: 'start' });
  }, [accountId]);

  return <section ref={page} aria-labelledby={headingId} className="space-y-5">
    <header className="space-y-3">
      <Link to={referralPageUrl()} className={`${promotionSecondary} min-h-11`}>
        <ArrowLeft aria-hidden="true" className="size-4" />Back to Referrals
      </Link>
      <h1 ref={heading} id={headingId} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none sm:text-3xl">
        Referral account #{accountId}
      </h1>
    </header>
    <ReferralAccountContent accountId={accountId} tab={tab} onPreview={onPreview}
      onTabChange={(id) => navigate(referralPageUrl(accountId, id), { replace: true, preventScrollReset: true })} />
  </section>;
}

export function ReferralDetailsDialog({ accountId, onClose }) {
  const [trail, setTrail] = useState([accountId]);
  const [tab, setTab] = useState('invites');
  const dialog = useRef(null);
  const headingId = useId();
  const activeId = trail.at(-1);
  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  function previewAccount(id) {
    if (String(id) === String(activeId)) return;
    setTab('invites');
    setTrail((previous) => [...previous, id]);
    dialog.current?.scrollTo({ top: 0 });
  }

  return <dialog ref={dialog} aria-labelledby={headingId} onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-6xl overflow-auto overscroll-contain rounded-2xl border border-slate-200 bg-slate-50 p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-800 dark:bg-[#13161c] dark:text-zinc-100">
    <div className="space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-2">
        {trail.length > 1 && <button type="button" aria-label="Back to previous account" className={icon} onClick={() => {
          setTab('invites'); setTrail((previous) => previous.slice(0, -1));
        }}><ArrowLeft aria-hidden="true" className="size-4" /></button>}
        <h2 id={headingId} className="min-w-0 flex-1 text-lg font-bold sm:text-xl">Referral account #{activeId}</h2>
        <Link to={referralPageUrl(activeId, tab)} className={`${promotionPrimary} order-last min-h-11 basis-full sm:order-none sm:basis-auto`}>
          <ArrowUpRight aria-hidden="true" className="size-4" />Open full details
        </Link>
        <button type="button" aria-label="Close referral preview" onClick={onClose} className={icon}><X aria-hidden="true" className="size-4" /></button>
      </header>
      <ReferralAccountContent accountId={activeId} tab={tab} onTabChange={setTab} onPreview={previewAccount} />
    </div>
  </dialog>;
}
