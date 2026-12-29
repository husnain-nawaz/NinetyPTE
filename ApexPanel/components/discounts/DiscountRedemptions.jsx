import { useRef, useState } from 'react';
import { ArrowUpRight, CalendarDays, History, Plus, RefreshCw, Search, Undo2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { accountKeyFromNumber, formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { MAX_COMMERCE_INTEGER } from '../../../backend/shared/commerceRecords';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import AdminDateRangePicker from '../AdminDateRangePicker';
import AdminDateTimeField from '../AdminDateTimeField';
import { formatCalendarRange } from '../adminCalendarDates';
import { fieldClass, labelClass } from '../commerce/recordDisplay';
import { TablePagination, TableViewport } from '../PaginatedTable';
import { recordDiscountRedemption, voidDiscountRedemption } from './discountApi';
import { DISCOUNT_AUDIENCES } from '../../../backend/shared/discountAudience';
import {
  DiscountBadge, DiscountLoadError, discountButton, discountCard, discountDate, discountHead, discountIconButton, discountInput,
  discountMuted, discountPrimary, discountRows, formatNumber, useDiscountData,
} from './DiscountWorkspaceUi';

const sourceLabel = { paid_payment: 'Paid transaction', external: 'External receipt' };

export function RecordRedemptionForm({ coupon, promotions, onCancel, onSaved }) {
  const [draft, setDraft] = useState({ source: 'paid_payment', accountNumber: '', paymentId: '', orderId: '', reference: '', promotionId: '', redeemedAt: '', amountSaved: '', currency: 'PKR' });
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const paid = draft.source === 'paid_payment';
  const system = Boolean(coupon.system_key);
  const attribution = promotions.find(({ id }) => id === draft.promotionId);

  async function record() {
    setError('');
    setConfirming(false);
    setSaving(true);
    try {
      await recordDiscountRedemption(coupon.id, {
        ...draft,
        orderId: system && !paid ? draft.orderId : undefined,
        redeemedAt: draft.redeemedAt ? new Date(draft.redeemedAt).toISOString() : null,
      });
      onSaved();
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  }

  return <form aria-label="Record a confirmed redemption" className={`${discountCard} space-y-4 p-4 sm:p-5`} onSubmit={(event) => {
    event.preventDefault();
    if (!accountKeyFromNumber(draft.accountNumber)) {
      setError('Enter a valid 12-digit account number.');
      return;
    }
    setError('');
    if (!saving) setConfirming(true);
  }}>
    <div>
      <h2 className="text-base font-bold">Record a confirmed redemption</h2>
      <p className={`mt-1 ${discountMuted}`}>Use a paid transaction or the receipt for a completed external sale. Each reference can count once.</p>
    </div>
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
      <label className={labelClass}>Evidence
        <select aria-label="Evidence" className={fieldClass} value={draft.source} onChange={(event) => update('source', event.target.value)}>
          {Object.entries(sourceLabel).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className={labelClass}>Account number
        <input className={fieldClass} inputMode="numeric" required maxLength={13} value={draft.accountNumber}
          onChange={(event) => update('accountNumber', event.target.value)} />
      </label>
      {paid ? <label className={labelClass}>Paid transaction ID
        <input className={fieldClass} type="number" required min="1" max={MAX_COMMERCE_INTEGER} step="1" value={draft.paymentId}
          onChange={(event) => update('paymentId', event.target.value)} />
      </label> : <label className={labelClass}>External receipt or order reference
        <input className={fieldClass} required maxLength={120} value={draft.reference} onChange={(event) => update('reference', event.target.value)} />
      </label>}
      {system && !paid && <label className={labelClass}>Checkout order ID
        <input className={fieldClass} type="number" required min="1" max={MAX_COMMERCE_INTEGER} step="1" value={draft.orderId}
          onChange={(event) => update('orderId', event.target.value)} />
      </label>}
      {!system && <label className={labelClass}>Promotion
        <select aria-label="Promotion" required={!paid} className={fieldClass} value={draft.promotionId} onChange={(event) => update('promotionId', event.target.value)}>
          <option value="">{paid ? 'Use checkout promotion' : 'Choose a linked promotion'}</option>
          {promotions.filter(({ linked }) => linked).map((promotion) => (
            <option key={promotion.id} value={promotion.id}>{promotion.name}{promotion.archived ? ' (archived)' : ''}</option>
          ))}
        </select>
      </label>}
      {!system && <AdminDateTimeField label="Redeemed at (defaults to now)" value={draft.redeemedAt} onChange={(value) => update('redeemedAt', value)} />}
      {!system && <label className={labelClass}>Savings amount (optional)
        <input className={fieldClass} type="number" min="0.01" max="99999999.99" step="0.01" value={draft.amountSaved}
          onChange={(event) => update('amountSaved', event.target.value)} />
      </label>}
      {!system && !paid && draft.amountSaved && <label className={labelClass}>Currency
        <input className={fieldClass} required pattern="[A-Za-z]{3}" maxLength={3} value={draft.currency}
          onChange={(event) => update('currency', event.target.value.toUpperCase())} />
      </label>}
    </fieldset>
    {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="submit" className={discountPrimary} disabled={saving}><Plus aria-hidden="true" className="size-4" />{saving ? 'Recording…' : 'Review redemption'}</button>
      <button type="button" className={discountButton} disabled={saving} onClick={onCancel}>Cancel</button>
    </div>
    {confirming && <AccountConfirmationDialog title="Confirm discount redemption?"
      description={`${system ? 'This built-in offer' : coupon.code} will count as used by account ${formatAccountNumber(draft.accountNumber.trim().replace(/^#/, ''))}${attribution ? ` through ${attribution.name}` : ''}.`}
      confirmLabel="Record redemption" onCancel={() => setConfirming(false)} onConfirm={record} />}
  </form>;
}

function VoidRedemptionForm({ redemption, onCancel, onSaved }) {
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setSaving(true);
    setConfirming(false);
    setError('');
    try {
      await voidDiscountRedemption(redemption.id, reason);
      onSaved();
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  }
  return (
    <form className="space-y-3 border-b border-slate-200 p-4 dark:border-zinc-800" onSubmit={(event) => {
      event.preventDefault();
      if (reason.trim()) setConfirming(true);
    }}>
      <label className={labelClass}>Reason for voiding redemption #{redemption.id}
        <textarea className={fieldClass} value={reason} maxLength={300} rows={2} required disabled={saving} onChange={(event) => setReason(event.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!reason.trim() || saving} className={`${discountButton} text-rose-700 dark:text-rose-300`}>Review void</button>
        <button type="button" disabled={saving} className={discountButton} onClick={onCancel}>Cancel</button>
      </div>
      {confirming && <AccountConfirmationDialog title="Void this redemption?" danger
        description={`Redemption #${redemption.id} will stay in history and stop counting toward the usage limits.`}
        confirmLabel="Void redemption" onCancel={() => setConfirming(false)} onConfirm={save} />}
    </form>
  );
}

function RedemptionPerson({ row, canSeeUsers, canSeeUserBilling, canSeeDeleted }) {
  const accountNumber = formatAccountNumber(row.accountNumber);
  const name = row.account?.name || (accountNumber ? `Account ${accountNumber}` : 'Account unavailable');
  return <>
    {canSeeUsers && row.account && (!row.account.deletedAt || canSeeDeleted)
      ? <Link to={`?view=users&account=${row.account.deletedAt ? row.user_id : row.accountNumber || row.user_id}${canSeeUserBilling ? `&tab=billing&section=discount-redemptions&record=${row.id}` : ''}`}
        className="inline-flex items-center gap-1 break-words font-semibold text-theme-primary hover:underline dark:text-theme-dark-accent">
        {name}<ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
      </Link> : <span className="break-words font-semibold">{name}</span>}
    {row.account && <p className={`mt-0.5 break-all ${discountMuted}`}>{accountNumber && `${accountNumber} · `}{row.account.email}</p>}
  </>;
}

export default function DiscountRedemptions({ couponId, promotions = [], initialPromotion = '', revision, canRedeem, canSeeUsers, canSeeUserBilling, canSeeDeleted, onChanged }) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ search: '', status: '', source: '', attribution: '', promotion: initialPromotion, dateFrom: '', dateThrough: '', page: 1, pageSize: 20 });
  const [voidTarget, setVoidTarget] = useState(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const dateTrigger = useRef(null);
  const changeFilters = (changes) => setFilters((current) => ({ ...current, page: 1, ...changes }));
  const params = new URLSearchParams({ ...filters, ...(couponId && { coupon: couponId }) });
  const request = useDiscountData(`redemptions?${params}`, revision);
  const page = request.data?.page ?? filters.page;
  const items = request.data?.items ?? [];
  const tag = couponId ? 'Coupon redemptions' : 'All redemptions';
  const hasDateFilter = Boolean(filters.dateFrom || filters.dateThrough);
  const dateLabel = formatCalendarRange(filters.dateFrom, filters.dateThrough) || 'All dates';

  return (
    <section aria-label={tag} className={`${discountCard} overflow-hidden`}>
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <h2 className="flex items-center gap-2 text-base font-bold"><History aria-hidden="true" className="size-4 text-theme-primary dark:text-theme-dark-accent" /> {tag}</h2>
        <button type="button" className={discountIconButton} aria-label="Refresh redemptions" title="Refresh redemptions" onClick={request.refresh}><RefreshCw aria-hidden="true" className="size-4" /></button>
      </header>
      <form className="flex flex-wrap gap-2 border-b border-slate-200 p-4 dark:border-zinc-800" onSubmit={(event) => {
        event.preventDefault();
        changeFilters({ search: search.trim() });
      }}>
        <label className="relative min-w-0 basis-40 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 hidden size-4 text-slate-500 sm:block" />
          <input type="search" aria-label="Find redemption by code, account number, or reference" placeholder="Code, account #, or reference"
            className={`${discountInput} w-full max-sm:h-11 sm:pl-9`} maxLength={120} value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button type="submit" title="Search" className={discountIconButton}>
          <Search aria-hidden="true" className="size-4 sm:hidden" /><span className="sr-only sm:not-sr-only">Search</span>
        </button>
        <select className={discountInput} aria-label="Redemption status" value={filters.status} onChange={(event) => changeFilters({ status: event.target.value })}>
          <option value="">All statuses</option><option value="confirmed">Confirmed</option><option value="voided">Voided</option>
        </select>
        <select className={discountInput} aria-label="Redemption evidence" value={filters.source} onChange={(event) => changeFilters({ source: event.target.value })}>
          <option value="">All evidence</option>
          {Object.entries(sourceLabel).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select className={discountInput} aria-label="Promotion attribution" value={filters.promotion ? `promo:${filters.promotion}` : filters.attribution}
          onChange={(event) => {
            const value = event.target.value;
            changeFilters(value.startsWith('promo:') ? { attribution: '', promotion: value.slice(6) } : { attribution: value, promotion: '' });
          }}>
          <option value="">All sources</option><option value="promo">From a promotion</option><option value="offer">Built-in offer</option><option value="direct">Direct or unknown</option>
          {filters.promotion && !promotions.some(({ id }) => id === filters.promotion) && <option value={`promo:${filters.promotion}`}>Selected promotion</option>}
          {promotions.map(({ id, name }) => <option key={id} value={`promo:${id}`}>{name}</option>)}
        </select>
        <button ref={dateTrigger} type="button" onClick={() => setCalendarOpen(true)} className={hasDateFilter ? discountButton : discountIconButton}
          aria-label={`Filter redemption dates (UTC), ${dateLabel}`} title="Filter redemption dates" aria-haspopup="dialog" aria-expanded={calendarOpen}>
          <CalendarDays aria-hidden="true" className="size-4" /><span className={hasDateFilter ? undefined : 'sr-only sm:not-sr-only'}>{dateLabel}</span>
        </button>
      </form>
      {calendarOpen && <AdminDateRangePicker triggerRef={dateTrigger} title="Redemption dates (UTC)"
        dateFrom={filters.dateFrom} dateThrough={filters.dateThrough} onRangeChange={(dateFrom, dateThrough) => changeFilters({ dateFrom, dateThrough })}
        onDismiss={() => setCalendarOpen(false)} />}
      {canRedeem && voidTarget && <VoidRedemptionForm key={voidTarget.id} redemption={voidTarget} onCancel={() => setVoidTarget(null)}
        onSaved={() => { setVoidTarget(null); onChanged('Redemption voided.'); }} />}
      <TableViewport label={`${tag} table`} loading={request.loading}>
        <table className="w-full min-w-80 table-fixed text-left text-xs">
          <thead className={discountHead}>
            <tr>
              <th scope="col" className="px-4 py-3">Redemption</th>
              <th scope="col" className="w-[30%] px-3 py-3 @3xl:w-[22%]">User</th>
              <th scope="col" className="hidden w-1/6 px-3 py-3 @3xl:table-cell">Promotion</th>
              <th scope="col" className="hidden w-[24%] px-3 py-3 @xl:table-cell @3xl:w-[17%]">Evidence</th>
              <th scope="col" className="hidden w-[13%] px-3 py-3 @3xl:table-cell">Savings</th>
              <th scope="col" className="w-22 px-1.5 py-3 @xl:w-24 @xl:px-3">Status</th>
              {canRedeem && <th scope="col" className="w-14"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody aria-busy={request.loading} className={discountRows}>
            {request.loading && <TableRowsSkeleton count={4}
              cells={['h-10 w-4/5', 'h-6 w-4/5', 'h-4 w-3/4', 'h-6 w-4/5', 'h-4 w-3/4', 'h-5 w-full', ...(canRedeem ? ['size-6'] : [])]}
              cellClassName="h-21 px-3 py-3 nth-3:hidden nth-4:hidden nth-5:hidden @xl:nth-4:table-cell @3xl:nth-3:table-cell @3xl:nth-5:table-cell" />}
            {items.map((row) => (
              <tr key={row.id} className="align-top">
                <td className="px-4 py-3">
                  <p className="break-all text-sm font-bold">{row.coupon_code}</p>
                  <p className={`mt-0.5 ${discountMuted}`}>#{row.id} · {discountDate(row.redeemed_at)}</p>
                  <p className={`mt-1 break-words @3xl:hidden ${discountMuted}`}>{row.promotion_name || (row.offer_id ? 'Built-in offer' : 'Direct or unknown')}</p>
                  <p className={`mt-1 break-all @xl:hidden ${discountMuted}`}>{sourceLabel[row.source_type]} · {row.reference}</p>
                  <details className="mt-1.5"><summary className="cursor-pointer font-semibold text-theme-primary dark:text-theme-dark-accent">Record details</summary>
                    <dl className={`mt-1 space-y-1 ${discountMuted}`}>
                      <div><dt className="inline font-semibold">Recorded by </dt><dd className="inline">#{row.recorded_by}</dd></div>
                      <div><dt className="inline font-semibold">Eligible accounts </dt><dd className="inline">{DISCOUNT_AUDIENCES[row.audience]}</dd></div>
                      {row.offer_id && <div><dt className="inline font-semibold">Offer </dt><dd className="inline">#{row.offer_id}</dd></div>}
                      <div><dt className="inline font-semibold">Total limit at use </dt><dd className="inline">{row.total_limit ?? 'Unlimited'}</dd></div>
                      <div><dt className="inline font-semibold">Per-user limit at use </dt><dd className="inline">{row.per_user_limit ?? 'Unlimited'}</dd></div>
                      {row.amount_saved != null && <div className="@3xl:hidden"><dt className="inline font-semibold">Savings </dt><dd className="inline">{row.currency} {formatNumber(row.amount_saved)}</dd></div>}
                      {row.void_reason && <div><dt className="inline font-semibold">Voided by #{row.voided_by} </dt><dd className="inline break-words">{row.void_reason}</dd></div>}
                    </dl>
                  </details>
                </td>
                <td className="min-w-0 px-3 py-3"><RedemptionPerson row={row} canSeeUsers={canSeeUsers} canSeeUserBilling={canSeeUserBilling} canSeeDeleted={canSeeDeleted} /></td>
                <td className="hidden break-words px-3 py-3 @3xl:table-cell">{row.promotion_name || (row.offer_id ? 'Built-in offer' : 'Direct or unknown')}</td>
                <td className="hidden px-3 py-3 @xl:table-cell">{sourceLabel[row.source_type]}<br /><span className={`break-all ${discountMuted}`}>{row.reference}</span></td>
                <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums @3xl:table-cell">{row.amount_saved == null ? '—' : `${row.currency} ${formatNumber(row.amount_saved)}`}</td>
                <td className="px-1.5 py-3 @xl:px-3"><DiscountBadge status={row.voided_at ? 'Voided' : 'Confirmed'} /></td>
                {canRedeem && <td className="pr-3 py-3">{!row.voided_at && <button type="button" data-apex-action="delete" aria-label={`Void redemption #${row.id}`} title="Void redemption"
                  className="grid size-11 cursor-pointer place-items-center rounded-lg text-rose-700 hover:bg-rose-500/10 sm:size-8 dark:text-rose-300"
                  onClick={() => setVoidTarget(row)}><Undo2 aria-hidden="true" className="size-4" /></button>}</td>}
              </tr>
            ))}
            {!request.loading && !items.length && <tr><td colSpan={canRedeem ? 7 : 6} className="px-4 py-10 text-center text-sm text-slate-600 dark:text-zinc-400">
              {request.error ? <DiscountLoadError request={request} /> : 'No redemptions match this view.'}
            </td></tr>}
          </tbody>
        </table>
      </TableViewport>
      <TablePagination label="Redemption pages" itemName="redemption" data={request.data ?? (request.loading ? request.previousData : undefined)}
        page={page} pageSize={filters.pageSize} loading={request.loading} error={request.error}
        onPageChange={(page) => changeFilters({ page })} onPageSizeChange={(pageSize) => changeFilters({ pageSize })} />
    </section>
  );
}
