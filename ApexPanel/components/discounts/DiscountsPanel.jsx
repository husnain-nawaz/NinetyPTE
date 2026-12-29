import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import { useEffect, useState } from 'react';
import { ListRowsSkeleton, LoadingNumber, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { ArrowLeft, ArrowUpRight, Copy, Megaphone, Pause, Pencil, Play, Plus, RefreshCw, RotateCcw, Search, Tags, TicketCheck, Trash2, UsersRound, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { DISCOUNT_AUDIENCES } from '../../../backend/shared/discountAudience';
import { SYSTEM_DISCOUNTS, SYSTEM_OFFER_ACTIVITY_WINDOW_DAYS, SYSTEM_OFFER_COOLDOWN_DAYS, SYSTEM_OFFER_MAX_IMPRESSIONS, SYSTEM_OFFER_PRACTICE_DAYS, SYSTEM_OFFER_WINDOW_DAYS } from '../../../backend/shared/systemDiscounts';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { TablePagination, TableViewport } from '../PaginatedTable';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import RecycleRecordConfirmation from '../recycle-bin/RecycleRecordConfirmation';
import useSuccessNotice from '../useSuccessNotice';
import { changeDiscountTrash, saveDiscountCode, setDiscountEnabled } from './discountApi';
import DiscountEditor from './DiscountEditor';
import DiscountRedemptions, { RecordRedemptionForm } from './DiscountRedemptions';
import {
  DiscountBadge, DiscountLoadError, discountButton, discountCard, discountDate, discountHead, discountIconButton, discountInput, discountMuted,
  discountPrimary, discountRows, discountValue, formatNumber, UsageMeter, useDiscountData,
} from './DiscountWorkspaceUi';

const statuses = { draft: 'Draft', available: 'Available', paused: 'Paused', scheduled: 'Scheduled', expired: 'Expired', limit: 'Usage limit reached' };
const archiveActions = {
  trash: { message: 'The code will stop working. Its linked promotions and redemption history will remain available.', notice: 'Discount moved to the Recycle Bin.' },
  restore: { message: 'The code will return inactive. Activate it when it is ready to use.', notice: 'Discount restored.' },
  purge: { message: 'This permanently removes the coupon code. Recorded redemptions and their promotion history will remain in the ledger.', notice: 'Discount permanently deleted.' },
};

function queryLink(params, changes) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, String(value));
    else next.delete(key);
  }
  return `?${next}`;
}

function Metric({ label, value, loading, Icon }) {
  return <div className={`${discountCard} min-w-0 space-y-2 p-3.5 sm:p-4`}>
    <dt className="text-xs font-semibold text-slate-600 dark:text-zinc-400">{label}</dt>
    <dd className="flex items-center justify-between gap-2">
      <span className="min-h-7 min-w-0 break-all text-xl font-black tabular-nums sm:text-2xl">
        <LoadingNumber loading={loading} value={value == null ? null : formatNumber(value)} fallback="Unavailable" className="w-12 max-w-full" />
      </span>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-theme-accent-soft text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">
        <Icon aria-hidden="true" className="size-4" />
      </span>
    </dd>
  </div>;
}

function Summary({ summary, archived, loading }) {
  return <dl aria-label="Discount summary" aria-busy={loading} className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
    <Metric label={archived ? 'Archived codes' : 'Available codes'} value={archived ? summary?.codes : summary?.available} loading={loading} Icon={Tags} />
    <Metric label="Confirmed redemptions" value={summary?.uses} loading={loading} Icon={TicketCheck} />
    <Metric label="Unique users" value={summary?.users} loading={loading} Icon={UsersRound} />
    <Metric label="Promotion redemptions" value={summary?.promotionUses} loading={loading} Icon={Megaphone} />
  </dl>;
}

function RowActions({ coupon, canManage, canRecycle, onEdit, onArchive, onStatus }) {
  const archived = Boolean(coupon.trashed_at);
  const active = Boolean(Number(coupon.is_active));
  const archiveLabel = archived ? 'Restore' : 'Delete custom discount';
  return <div className="flex flex-wrap items-center gap-2">
    {!archived && canManage && onStatus && <button type="button" aria-haspopup="dialog" className={active ? discountButton : discountPrimary} onClick={() => onStatus(coupon)}>
      {active ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}{active ? 'Pause' : 'Activate'}
    </button>}
    {!archived && !coupon.system_key && canManage && <button type="button" aria-label="Edit code" title="Edit code" className={discountIconButton} onClick={() => onEdit(coupon)}>
      <Pencil aria-hidden="true" className="size-4" />
    </button>}
    {!coupon.system_key && canRecycle && <button type="button" data-apex-action={archived ? undefined : 'delete'} aria-label={archiveLabel} title={archiveLabel} className={discountIconButton} aria-haspopup="dialog"
      onClick={() => onArchive({ coupon, action: archived ? 'restore' : 'trash' })}>
      {archived ? <RotateCcw aria-hidden="true" className="size-4" /> : <Trash2 aria-hidden="true" className="size-4" />}
    </button>}
    {canRecycle && archived && <PermanentDeleteButton label={`discount ${coupon.code}`} onClick={() => onArchive({ coupon, action: 'purge' })} />}
  </div>;
}

function CouponList({ request, params, archived, system, onFilter, canRecycle, onArchive }) {
  const query = params.get('q') || '';
  const [search, setSearch] = useState(query);
  useEffect(() => setSearch(query), [query]);
  const { data, error, loading } = request;
  const hasActions = !system && canRecycle;
  const page = data?.page ?? (Math.max(1, Math.trunc(Number(params.get('page')))) || 1);
  const pageSize = data?.pageSize ?? (Number(params.get('size')) || 20);
  const listLabel = archived ? 'Archived discount codes' : system ? 'Built-in offers' : 'Discount codes';
  return <section aria-label={listLabel} className={`${discountCard} overflow-hidden`}>
    <form className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4 dark:border-zinc-800" onSubmit={(event) => {
      event.preventDefault();
      onFilter({ q: search.trim(), page: null });
    }}>
      <label className="relative min-w-0 basis-40 flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 hidden size-4 text-slate-500 sm:block" />
        <input type="search" aria-label={`Search ${listLabel.toLowerCase()}`} placeholder={system ? 'Search by offer name' : 'Search by coupon code'} maxLength={48} value={search}
          onChange={(event) => setSearch(event.target.value)} className={`${discountInput} w-full max-sm:h-11 sm:pl-9`} />
      </label>
      <button type="submit" title="Search" className={discountIconButton}>
        <Search aria-hidden="true" className="size-4 sm:hidden" /><span className="sr-only sm:not-sr-only">Search</span>
      </button>
      {!archived && <select aria-label="Discount status" className={discountInput} value={params.get('status') || ''}
        onChange={(event) => onFilter({ status: event.target.value, page: null })}>
        <option value="">All statuses</option>
        {Object.entries(statuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>}
      {(params.get('q') || params.get('status')) && <button type="button" title="Reset filters" className={discountIconButton} onClick={() => {
        setSearch('');
        onFilter({ q: null, status: null, page: null });
      }}><X aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Reset filters</span></button>}
    </form>
    <TableViewport label={`${listLabel} table`} loading={loading && !data}>
      <table className="w-full table-fixed text-left text-sm">
        <thead className={discountHead}>
          <tr>
            <th scope="col" className="px-4 py-3">Code</th>
            <th scope="col" className="w-[36%] px-3 py-3 @2xl:w-1/4">Usage</th>
            <th scope="col" className="hidden w-1/5 px-3 py-3 @2xl:table-cell">Schedule</th>
            <th scope="col" className="hidden w-1/6 px-3 py-3 @2xl:table-cell">Status</th>
            {hasActions && <th scope="col" className={archived ? 'w-15 @md:w-28' : 'w-15'}><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody aria-busy={loading} className={discountRows}>
          {loading && !data && <TableRowsSkeleton cellClassName="h-20 px-3"
            cells={['h-4 w-4/5', 'h-4 w-3/4', 'h-3 w-4/5', 'h-5 w-3/4', ...(hasActions ? ['size-7'] : [])]}
            columnClassNames={['', '', 'hidden @2xl:table-cell', 'hidden @2xl:table-cell']} />}
          {data?.items.map((coupon) => (
            <tr key={coupon.id} className="align-top hover:bg-slate-50 dark:hover:bg-zinc-900">
              <td className="min-w-0 px-4 py-3">
                <Link to={queryLink(params, { coupon: coupon.id })} className="inline-flex items-center gap-1.5 break-all font-bold text-theme-primary hover:underline dark:text-theme-dark-accent">
                  {SYSTEM_DISCOUNTS[coupon.system_key]?.name ?? coupon.code}<ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                </Link>
                <p className={`mt-1 ${discountMuted}`}>{discountValue(coupon)}{coupon.linkedPromotions ? ` · ${coupon.linkedPromotions} linked` : ''}</p>
                <p className={discountMuted}>{coupon.system_key === 'renewal' ? 'Customers with an expired paid plan' : DISCOUNT_AUDIENCES[coupon.audience] ?? DISCOUNT_AUDIENCES.everyone}</p>
                <div className="mt-1 @2xl:hidden"><DiscountBadge coupon={coupon} /></div>
              </td>
              <td className="min-w-0 px-3 py-3"><UsageMeter used={coupon.used_count} limit={coupon.max_uses} /></td>
              <td className={`hidden px-3 py-3 @2xl:table-cell ${discountMuted}`}>
                {coupon.starts_at && <p>Starts {discountDate(coupon.starts_at)}</p>}
                <p>{coupon.expires_at ? `Expires ${discountDate(coupon.expires_at)}` : 'No expiry'}</p>
              </td>
              <td className="hidden px-3 py-3 @2xl:table-cell"><DiscountBadge coupon={coupon} /></td>
              {hasActions && <td className="px-2 py-3"><RowActions coupon={coupon} canRecycle onArchive={onArchive} /></td>}
            </tr>
          ))}
          {!loading && !data?.items.length && <tr><td colSpan={hasActions ? 5 : 4} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-400">
            {error ? <DiscountLoadError request={request} /> : 'No discounts match this view.'}
          </td></tr>}
        </tbody>
      </table>
    </TableViewport>
    <TablePagination label="Discount pages" itemName="code" page={page} pageSize={pageSize}
      data={data ?? (loading ? request.previousData : undefined)} loading={loading} error={error}
      onPageChange={(page) => onFilter({ page })} onPageSizeChange={(size) => onFilter({ size, page: null })} />
  </section>;
}

function LinkedPromotions({ promotions, unavailable, canSeePromotions }) {
  return <section className={`${discountCard} space-y-3 p-4 sm:p-5`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-bold"><Megaphone aria-hidden="true" className="size-4 text-theme-primary dark:text-theme-dark-accent" /> Promotion attribution</h2>
      {canSeePromotions && <Link to="?view=promotions" title="Open Promotions" className={discountIconButton}>
        <span className="sr-only sm:not-sr-only">Open Promotions</span><ArrowUpRight aria-hidden="true" className="size-4" />
      </Link>}
    </div>
    {unavailable && <p role="status" className="text-xs text-amber-800 dark:text-amber-300">Current promotion links are temporarily unavailable.</p>}
    {!promotions.length ? <p className={discountMuted}>No linked promotions or attributed redemptions yet.</p> : <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {promotions.map((promo) => (
        <li key={promo.id} className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-start justify-between gap-1.5">
            <h3 className="min-w-0 break-words text-sm font-bold">{promo.name}</h3>
            <DiscountBadge status={promo.archived ? 'Archived' : !promo.linked ? 'Previous link' : promo.enabled ? 'Enabled' : 'Paused'} />
          </div>
          <p className={`mt-1 capitalize ${discountMuted}`}>{promo.placement?.replace(/-/g, ' ')}</p>
          <p className="mt-2 text-xs font-semibold">{formatNumber(promo.uses)} confirmed · {formatNumber(promo.users)} {promo.users === 1 ? 'user' : 'users'}</p>
        </li>
      ))}
    </ul>}
  </section>;
}

function BackToDiscountCodes({ params }) {
  return <Link to={queryLink(params, { coupon: null, promotion: null })} title="Back to discount codes" className={discountIconButton}>
    <ArrowLeft aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Back to discount codes</span>
  </Link>;
}

function SystemOfferSettings({ coupon, delivery }) {
  const renewal = coupon.system_key === 'renewal';
  return <section className={`${discountCard} space-y-3 p-4 sm:p-5`} aria-label="Built-in offer settings">
    <h2 className="text-base font-bold">Fixed offer settings</h2>
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <div><dt className="font-semibold">Eligibility</dt><dd className={discountMuted}>{renewal
        ? `Paid plan expired within the last ${SYSTEM_OFFER_WINDOW_DAYS} days, with no current plan or completed renewal.`
        : `First paid plan within ${SYSTEM_OFFER_WINDOW_DAYS} days of account creation. One welcome discount per account.`}</dd></div>
      <div><dt className="font-semibold">Eligible plans</dt><dd className={discountMuted}>{renewal
        ? 'Recommends the previous plan or a longer plan at random. All eligible plans remain selectable.'
        : 'Any available subscription plan.'}</dd></div>
      <div><dt className="font-semibold">When it appears</dt><dd className={discountMuted}>During subscription checkout, or on the dashboard after practice or mock activity on {SYSTEM_OFFER_PRACTICE_DAYS} different days in the last {SYSTEM_OFFER_ACTIVITY_WINDOW_DAYS} days.</dd></div>
      <div><dt className="font-semibold">Reminder limit</dt><dd className={discountMuted}>Up to {SYSTEM_OFFER_MAX_IMPRESSIONS} dashboard reminders per offer, at least {SYSTEM_OFFER_COOLDOWN_DAYS} days apart. Dismissing hides future reminders for this offer type.</dd></div>
    </dl>
    {delivery && <dl className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 dark:border-zinc-800">
      {[['Reminders shown', delivery.impressions], ['Accounts reached', delivery.users], ['Dismissed', delivery.dismissed]].map(([label, count]) => (
        <div key={label}><dt className={discountMuted}>{label}</dt><dd className="text-lg font-bold">{formatNumber(count)}</dd></div>
      ))}
    </dl>}
  </section>;
}

function CouponDetails({ data, params, access, onEdit, onArchive, onStatus, onChanged, revision }) {
  const [recording, setRecording] = useState(false);
  const { coupon, summary, promotions, promotionsUnavailable } = data;
  const system = SYSTEM_DISCOUNTS[coupon.system_key];
  const unlinkedUses = Math.max(0, coupon.used_count - summary.uses);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackToDiscountCodes params={params} />
        <RowActions coupon={coupon} canManage={access.canManage} canRecycle={access.canRecycle} onEdit={onEdit} onArchive={onArchive} onStatus={onStatus} />
      </div>
      <section className={`${discountCard} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-lg font-black sm:text-xl">{system?.name ?? coupon.code}</h2>
              <DiscountBadge coupon={coupon} />
            </div>
            <p className={`mt-1 ${discountMuted}`}>{system ? 'Built-in offer' : `Coupon #${coupon.id}`} · {discountValue(coupon)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!system && <button type="button" title="Copy code" className={discountIconButton} onClick={async () => {
              try { await navigator.clipboard.writeText(coupon.code); onChanged('Coupon code copied.', false); }
              catch { onChanged('Clipboard unavailable. You can select the code to copy it.', false); }
            }}><Copy aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Copy code</span></button>}
            {access.canRedeem && !coupon.trashed_at && !Number(coupon.is_draft) && !recording && (
              <button type="button" className={discountPrimary} onClick={() => setRecording(true)}><Plus aria-hidden="true" className="size-4" /> Record use</button>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900">
            <dt className={discountMuted}>Eligible accounts</dt>
            <dd className="mt-1 text-sm font-bold">{coupon.system_key === 'renewal' ? 'Customers with an expired paid plan' : DISCOUNT_AUDIENCES[coupon.audience] ?? DISCOUNT_AUDIENCES.everyone}</dd>
            {coupon.audience === 'new_users' && <dd className={discountMuted}>Within {coupon.new_user_days} days of sign-up</dd>}
            {coupon.audience === 'selected_users' && <dd className={`break-words ${discountMuted}`}>{coupon.eligibleAccountNumbers?.map((number) => `#${number}`).join(', ')}</dd>}
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Total usage limit</dt><dd className="mt-1"><UsageMeter used={coupon.used_count} limit={coupon.max_uses} /></dd></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Per-user limit</dt><dd className="mt-1 text-sm font-bold">{coupon.system_key === 'renewal' ? 'Once per expired plan' : coupon.max_uses_per_user ?? 'Unlimited'}</dd><dd className={`mt-1 ${discountMuted}`}>{summary.users} tracked {summary.users === 1 ? 'user' : 'users'}</dd></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Validity</dt><dd className="mt-1 text-sm font-bold">{discountDate(coupon.starts_at, 'Starts immediately')}</dd><dd className={`mt-1 ${discountMuted}`}>{coupon.expires_at ? `Expires ${discountDate(coupon.expires_at)}` : 'No expiry'}</dd></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Confirmed redemptions</dt><dd className="mt-1 text-sm font-bold">{formatNumber(summary.uses)}</dd><dd className={`mt-1 ${discountMuted}`}>{formatNumber(summary.promotionUses)} attributed to promotions</dd></div>
        </dl>
        {unlinkedUses > 0 && <p className={discountMuted}>The total includes {formatNumber(unlinkedUses)} earlier uses with no recorded user or promotion details.</p>}
      </section>
      {recording && <RecordRedemptionForm coupon={coupon} promotions={promotions} onCancel={() => setRecording(false)}
        onSaved={() => { setRecording(false); onChanged('Redemption recorded.'); }} />}
      {system ? <SystemOfferSettings coupon={coupon} delivery={data.delivery} />
        : <LinkedPromotions promotions={promotions} unavailable={promotionsUnavailable} canSeePromotions={access.canSeePromotions} />}
      <DiscountRedemptions key={params.get('promotion') || 'all'} couponId={coupon.id} promotions={promotions}
        initialPromotion={params.get('promotion') || ''} revision={revision} {...access} onChanged={onChanged} />
    </div>
  );
}

export default function DiscountsPanel({ canManage, canRecycle, canRedeem, canSeeUsers, canSeeUserBilling, canSeePromotions }) {
  const [params, setParams] = useSearchParams();
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [notice, setNotice] = useSuccessNotice();
  const section = params.get('section');
  const view = section === 'system' || section === 'redemptions' ? section : 'codes';
  const archived = view === 'codes' && params.get('recycle') === '1';
  const couponId = params.get('coupon');
  const listQuery = new URLSearchParams({ trashed: archived, page: params.get('page') || 1, pageSize: params.get('size') || 20,
    status: archived ? '' : params.get('status') || '', search: params.get('q') || '', kind: view === 'system' ? 'system' : 'custom' });
  const request = useDiscountData(couponId !== null ? `coupons/${encodeURIComponent(couponId || '0')}` : `coupons?${listQuery}`, revision);
  const detailData = request.data ?? (request.loading ? request.previousData : undefined);
  const access = { canManage, canRecycle, canRedeem, canSeeUsers, canSeeUserBilling, canSeePromotions, canSeeDeleted: canRecycle };
  const navigate = (changes) => setParams(new URLSearchParams(queryLink(params, changes)));
  const changes = (text, refresh = true) => {
    setNotice(text);
    if (refresh) setRevision((value) => value + 1);
  };
  const openEditor = (record = null) => setEditor({ record });
  const nextEnabled = statusTarget && !Number(statusTarget.is_active);
  const statusLabel = nextEnabled ? 'Activate' : 'Pause';
  const statusName = statusTarget && (SYSTEM_DISCOUNTS[statusTarget.system_key]?.name ?? statusTarget.code);

  return (
    <section aria-labelledby="discounts-heading" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <ApexPanelPageHeading id="discounts-heading" className="text-2xl font-black tracking-tight sm:text-3xl">Discounts</ApexPanelPageHeading>
          <p className={`mt-1 ${discountMuted}`}>Manage coupon rules and track confirmed uses by customer and promotion.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label="Refresh discounts" title="Refresh discounts" className={discountIconButton} onClick={() => setRevision((value) => value + 1)}>
            <RefreshCw aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Refresh</span>
          </button>
          {couponId === null && view === 'codes' && <RecycleBinToggle active={archived} onClick={() => navigate({ recycle: archived ? null : '1', page: null, status: null, q: null })} />}
          {canManage && view === 'codes' && !archived && <button type="button" className={discountPrimary} aria-haspopup="dialog" onClick={() => openEditor()}>
            <Plus aria-hidden="true" className="size-4" /> Create discount
          </button>}
        </div>
      </header>
      {notice && <p role="status" className="rounded-xl bg-theme-accent-soft px-4 py-2 text-sm font-semibold text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">{notice}</p>}
      {statusError && <p role="alert" className="rounded-xl bg-rose-500/10 px-4 py-2 text-sm text-rose-700 dark:text-rose-300">{statusError}</p>}
      {couponId === null && <nav aria-label="Discount views" className="flex flex-wrap gap-2">
        {[['codes', 'Custom codes'], ['system', 'Built-in offers'], ['redemptions', 'Redemption history']].map(([id, label]) => (
          <Link key={id} to={queryLink(params, { section: id === 'codes' ? null : id, recycle: null, page: null, status: null, q: null })}
            aria-current={view === id ? 'page' : undefined}
            className={`${discountButton} bg-white aria-[current=page]:border-theme-primary aria-[current=page]:bg-theme-accent-soft aria-[current=page]:text-theme-primary dark:bg-zinc-900 dark:aria-[current=page]:text-theme-dark-accent`}>
            {label}
          </Link>
        ))}
      </nav>}
      {couponId === null && <Summary summary={request.data?.summary} archived={archived} loading={request.loading} />}
      {couponId !== null ? (
        detailData ? <CouponDetails key={couponId} data={detailData} params={params} access={access}
          onEdit={openEditor} onArchive={setArchiveTarget} onStatus={setStatusTarget} onChanged={changes} revision={revision} />
          : <><BackToDiscountCodes params={params} />{request.error ? <div className={`${discountCard} p-4`}><DiscountLoadError request={request} /></div>
            : <ListRowsSkeleton label="Loading discount" className={discountCard} />}</>
      ) : view === 'redemptions' ? <DiscountRedemptions revision={revision} {...access} onChanged={changes} />
        : <CouponList key={`${view}:${archived}`} request={request} params={params} archived={archived} system={view === 'system'}
          onFilter={navigate} canRecycle={canRecycle} onArchive={setArchiveTarget} />}
      {canManage && editor && <DiscountEditor record={editor.record} onClose={() => setEditor(null)} onSave={async (fields, id) => {
        const saved = await saveDiscountCode(fields, id);
        if (!id) navigate({ coupon: saved.id, section: null, recycle: null, promotion: null });
        changes(id ? 'Discount code saved.' : 'Draft saved. Activate it when it is ready.');
      }} />}
      {canManage && statusTarget && <AccountConfirmationDialog title={`${statusLabel} ${statusName}?`}
        description={nextEnabled ? 'Eligible customers can use this discount within its rules.' : 'New checkouts and offer reminders will stop until the discount is activated again.'}
        confirmLabel={statusLabel} icon={nextEnabled ? Play : Pause} onCancel={() => setStatusTarget(null)} onConfirm={async () => {
          const id = statusTarget.id;
          setStatusTarget(null);
          setStatusError('');
          try { await setDiscountEnabled(id, nextEnabled); changes(nextEnabled ? 'Discount activated.' : 'Discount paused.'); }
          catch (error) { setStatusError(error.message); }
        }} />}
      {canRecycle && archiveTarget && <RecycleRecordConfirmation action={archiveTarget.action} label={archiveTarget.coupon.code}
        message={archiveActions[archiveTarget.action].message} onClose={() => setArchiveTarget(null)} onConfirm={async () => {
          const { coupon, action } = archiveTarget;
          await changeDiscountTrash(coupon.id, action);
          if (couponId) navigate({ coupon: null, promotion: null, recycle: action === 'trash' ? '1' : action === 'restore' ? null : params.get('recycle'), page: null });
          changes(archiveActions[action].notice);
        }} />}
    </section>
  );
}
