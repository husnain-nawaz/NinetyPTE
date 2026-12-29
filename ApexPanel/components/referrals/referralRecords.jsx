import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Search } from 'lucide-react';
import { APEX_PANEL_PATH } from '../../../backend/shared/apexPanel.js';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { SUBSCRIPTION_PLANS } from '../../../PTEDashboard/shared/subscription/buySubscriptionData';
import { apiRequest } from '../../services/adminApiRequest';
import { TableViewport } from '../PaginatedTable';
import { promotionInput, promotionSecondary } from '../promotions/PromotionEditorLayout';

export const referralApi = '/api/promo/referrals/admin';
export const muted = 'text-slate-600 dark:text-zinc-400';
export const cell = 'px-3 py-3 align-top sm:px-4';
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function referralPageUrl(accountId, tab) {
  const params = new URLSearchParams({ view: 'referrals' });
  if (accountId) params.set('referralAccount', accountId);
  if (tab && tab !== 'invites') params.set('referralTab', tab);
  return `${APEX_PANEL_PATH}?${params}`;
}

export const referralDate = (value) => value ? dateFormat.format(new Date(value)) : '—';
export const rewardLabel = { none: 'None', active: 'Active', queued: 'Queued', expired: 'Expired' };

export function accessLabel(subscription) {
  if (subscription?.source === 'referral') return 'Referral Premium';
  if (subscription?.source === 'complimentary') return 'Complimentary plan';
  return subscription ? 'Paid Premium' : 'Free';
}

export function useReferralRecords(path, filters) {
  const params = new URLSearchParams(Object.entries(filters ?? {}).filter(([, value]) => value));
  const scope = `${path}?${params}`;
  const [request, setRequest] = useState({ scope, cursor: null, version: 0 });
  const [result, setResult] = useState(null);
  if (request.scope !== scope) setRequest({ scope, cursor: null, version: request.version });
  const cursor = request.scope === scope ? request.cursor : null;
  const version = request.version;
  const current = result?.scope === scope && result.cursor === cursor && result.version === version;
  const error = current ? result.error : '';
  const pending = !current;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(cursor ? `${scope}&beforeId=${cursor}` : scope, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      setResult((previous) => ({ scope, cursor, version, data: cursor && previous?.scope === scope && previous.data
        ? { ...data, items: [...previous.data.items, ...data.items] } : data }));
    }, (failure) => {
      if (!controller.signal.aborted) setResult((previous) => ({ scope, cursor, version, data: previous?.data, error: failure.message }));
    });
    return () => controller.abort();
  }, [scope, cursor, version]);

  return { items: result?.data?.items ?? [], pending, error, more: current && !error ? result.data?.nextBeforeId : null,
    next: () => setRequest({ scope, cursor: result.data.nextBeforeId, version }),
    retry: () => setRequest({ scope, cursor, version: version + 1 }) };
}

export function ReferralSearch({ filters, onChange, placeholder, label, status = false }) {
  const [search, setSearch] = useState(filters.search ?? '');
  return <div className="grid gap-2 p-3 sm:grid-cols-2 xl:flex xl:flex-wrap sm:p-4">
    <form className="flex min-w-0 gap-2 xl:flex-[1_1_20rem]" onSubmit={(event) => {
      event.preventDefault(); onChange({ ...filters, search: search.trim() });
    }}>
      <input className={`${promotionInput} min-h-11 flex-1`} type="search" aria-label={label} value={search}
        placeholder={placeholder} maxLength={190} onChange={(event) => {
          setSearch(event.target.value);
          if (!event.target.value && filters.search) onChange({ ...filters, search: '' });
        }} />
      <button aria-label={label} type="submit" className={`${promotionSecondary} min-w-11 px-2`}>
        <Search aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Search</span>
      </button>
    </form>
    <select aria-label="Filter by conversion" className={`${promotionInput} min-h-11 xl:w-auto`} value={filters.conversion ?? ''}
      onChange={(event) => onChange({ ...filters, conversion: event.target.value })}>
      <option value="">All conversions</option><option value="converted">Converted</option><option value="unconverted">Unconverted</option>
    </select>
    <select aria-label={status ? 'Filter by reward plan' : 'Filter by purchased plan'} className={`${promotionInput} min-h-11 xl:w-auto`}
      value={filters.plan ?? ''} onChange={(event) => onChange({ ...filters, plan: event.target.value })}>
      <option value="">{status ? 'All reward plans' : 'All purchased plans'}</option>
      {SUBSCRIPTION_PLANS.map(({ id, badge }) => <option key={id} value={id}>{badge}</option>)}
    </select>
    {status && <select aria-label="Filter by reward status" className={`${promotionInput} min-h-11 xl:w-auto`} value={filters.status ?? ''}
      onChange={(event) => onChange({ ...filters, status: event.target.value })}>
      <option value="">All reward statuses</option>
      {Object.entries(rewardLabel).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>}
  </div>;
}

export function ReferralTable({ title, columns, records, empty, children }) {
  return <>
    {records.error && <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm text-rose-700 dark:text-rose-300">
      {records.error}<button type="button" className={promotionSecondary} onClick={records.retry}>Retry</button>
    </div>}
    <TableViewport label={title} fitContent loading={records.pending && !records.items.length}>
      <table aria-busy={records.pending} className="w-full min-w-[44rem] border-collapse text-left text-sm tabular-nums">
        <thead className="sticky top-0 z-1 bg-slate-50 text-xs font-semibold text-slate-700 dark:bg-zinc-900 dark:text-zinc-300">
          <tr>{columns.map((column) => <th scope="col" key={column} className={cell}>{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
          {records.items.map(children)}
          {records.pending && !records.items.length && <TableRowsSkeleton cells={columns.map(() => 'h-4 w-16 max-w-full')} />}
          {!records.pending && !records.error && !records.items.length && <tr><td colSpan={columns.length} className={`px-4 py-8 text-center ${muted}`}>{empty}</td></tr>}
        </tbody>
      </table>
    </TableViewport>
    {(records.more || (records.pending && records.items.length > 0)) && <div className="border-t border-slate-200 p-3 text-center dark:border-zinc-800">
      <button type="button" className={promotionSecondary} disabled={records.pending} onClick={records.next}>{records.pending ? 'Loading…' : 'Load more'}</button>
    </div>}
  </>;
}

export function AccountPreviewButton({ account, onClick }) {
  return <button type="button" title="Preview account" aria-label={`Preview ${account.name}, account ${account.accountNumber}`} aria-haspopup="dialog"
    className={`${promotionSecondary} min-h-11 min-w-11 px-2`} onClick={onClick}>
    <Eye aria-hidden="true" className="size-4" />
  </button>;
}

export function AccountIdentity({ account, detailsTo }) {
  return <>
    {detailsTo ? <Link to={detailsTo} className="inline-block rounded-sm font-bold wrap-anywhere text-theme-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-theme-primary dark:text-theme-dark-accent">
      {account.name}
    </Link> : <span className="block font-bold wrap-anywhere">{account.name}</span>}
    <span className={`block text-xs wrap-anywhere ${muted}`}>{account.email}</span>
    {account.accountNumber && <span className="mt-1 block font-mono text-xs text-theme-secondary dark:text-theme-dark-accent">#{account.accountNumber}</span>}
  </>;
}
