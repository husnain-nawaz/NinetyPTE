import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Gift, Link2, Users } from 'lucide-react';
import { LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../services/adminApiRequest';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { promotionPanel, promotionSecondary } from './promotions/PromotionEditorLayout';
import { ReferralDetailsDialog, ReferralDetailsPage } from './referrals/ReferralAccountDetails';
import { AccountIdentity, AccountPreviewButton, ReferralSearch, ReferralTable, accessLabel, cell, muted,
  referralApi, referralDate, referralPageUrl, rewardLabel, useReferralRecords } from './referrals/referralRecords';

function ReferralAccounts({ filters, setFilters, onPreview }) {
  const [totals, setTotals] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const records = useReferralRecords(referralApi, filters);

  useEffect(() => {
    const request = new AbortController();
    apiRequest(`${referralApi}/totals`, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setTotals({ data, attempt });
    }, (error) => {
      if (!request.signal.aborted) setTotals({ error: error.message, attempt });
    });
    return () => request.abort();
  }, [attempt]);

  const metrics = [['Used referral links', 'profiles', Link2], ['Invited accounts', 'invited', Users],
    ['Paid conversions', 'converted', Gift], ['Premium days awarded', 'days', CalendarDays]];
  return <section aria-labelledby="referrals-heading" className="space-y-5">
    <ApexPanelPageHeading id="referrals-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Referrals</ApexPanelPageHeading>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {metrics.map(([label, key, Icon]) => <section key={key} className={`${promotionPanel} p-4`}>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Icon aria-hidden="true" className="size-4 shrink-0 text-theme-primary dark:text-theme-dark-accent" />{label}
        </div>
        <p className="mt-2 text-2xl font-bold tabular-nums"><LoadingNumber loading={totals?.attempt !== attempt}
          value={totals?.data?.[key]} className="h-5 w-16" /></p>
      </section>)}
    </div>
    {totals?.attempt === attempt && totals.error && <p role="alert" className="flex items-center gap-3 text-sm">
      {totals.error}<button type="button" className={promotionSecondary} onClick={() => setAttempt(attempt + 1)}>Retry totals</button>
    </p>}
    <section className={`${promotionPanel} overflow-hidden`} aria-label="Referral accounts">
      <ReferralSearch filters={filters} onChange={setFilters} label="Search referral accounts" placeholder="Name, email, account # or referral code" status />
      <ReferralTable title="Referral accounts" columns={['Account', 'Referral code', 'Invited', 'Converted', 'Reward days', 'Current access', 'Preview']}
        records={records} empty={Object.values(filters).some(Boolean) ? 'No referral accounts match these filters.' : 'Accounts appear here after someone signs up through their referral link.'}>
        {(account) => <tr key={account.id}>
          <td className={cell}><AccountIdentity account={account} detailsTo={referralPageUrl(account.accountNumber)} /></td>
          <td className={`${cell} font-mono text-xs`}>{account.referralCode}</td>
          <td className={cell}>{account.totalInvited}</td>
          <td className={cell}>{account.converted}</td>
          <td className={cell}><p className="font-semibold">{account.referral.daysRemaining} remaining</p>
            <p className={`text-xs ${muted}`}>{account.referral.totalDays} earned · {rewardLabel[account.referral.status]}</p></td>
          <td className={cell}><p className="font-semibold">{accessLabel(account.subscription)}</p>
            {account.subscription && <p className={`text-xs ${muted}`}>Until {referralDate(account.subscription.expiresAt)}</p>}</td>
          <td className={cell}><AccountPreviewButton account={account} onClick={() => onPreview(account.accountNumber)} /></td>
        </tr>}
      </ReferralTable>
    </section>
  </section>;
}

export default function ReferralsPanel() {
  const [filters, setFilters] = useState({});
  const [searchParams, setSearchParams] = useSearchParams();
  const accountId = searchParams.get('referralAccount');
  const previewId = searchParams.get('referralPreview');

  function setPreview(id) {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (id) params.set('referralPreview', id);
      else params.delete('referralPreview');
      return params;
    }, { replace: true, preventScrollReset: true });
  }

  return <>
    {accountId ? <ReferralDetailsPage accountId={accountId} requestedTab={searchParams.get('referralTab')} onPreview={setPreview} />
      : <ReferralAccounts filters={filters} setFilters={setFilters} onPreview={setPreview} />}
    {previewId && <ReferralDetailsDialog key={previewId} accountId={previewId} onClose={() => setPreview(null)} />}
  </>;
}
