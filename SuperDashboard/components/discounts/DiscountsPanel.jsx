import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, Copy, Megaphone, Pencil, Plus, RefreshCw, RotateCcw, Search, Tags, TicketCheck, Trash2, UsersRound, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { DISCOUNT_AUDIENCES } from '../../../backend/shared/discountAudience';
import { TablePagination, TableViewport } from '../PaginatedTable';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import RecycleRecordConfirmation from '../recycle-bin/RecycleRecordConfirmation';
import useSuccessNotice from '../useSuccessNotice';
import { changeDiscountTrash, saveDiscountCode } from './discountApi';
import DiscountEditor from './DiscountEditor';
import DiscountRedemptions, { RecordRedemptionForm } from './DiscountRedemptions';
import {
  DiscountBadge, DiscountLoad, discountButton, discountCard, discountDate, discountHead, discountIconButton, discountInput, discountMuted,
  discountPrimary, discountRows, discountValue, formatNumber, UsageMeter, useDiscountData,
} from './DiscountWorkspaceUi';

const statuses = { available: 'Available', paused: 'Paused', scheduled: 'Scheduled', expired: 'Expired', limit: 'Usage limit reached' };
const archiveActions = {
  trash: { message: 'The code will stop working. Its linked promotions and redemption history will remain available.', notice: 'Discount moved to the Recycle Bin.' },
  restore: { message: 'The code will return paused. Enable it when it is ready to use.', notice: 'Discount restored.' },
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

function Metric({ label, value, Icon }) {
  return <div className={`${discountCard} min-w-0 space-y-2 p-3.5 sm:p-4`}>
    <dt className="text-xs font-semibold text-slate-600 dark:text-zinc-400">{label}</dt>
    <dd className="flex items-center justify-between gap-2">
      <span className="min-w-0 break-all text-xl font-black tabular-nums sm:text-2xl">{formatNumber(value)}</span>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-theme-accent-soft text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">
        <Icon aria-hidden="true" className="size-4" />
      </span>
    </dd>
  </div>;
}

function Summary({ summary, archived }) {
  return <dl aria-label="Discount summary" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
    <Metric label={archived ? 'Archived codes' : 'Available codes'} value={archived ? summary.codes : summary.available} Icon={Tags} />
    <Metric label="Confirmed redemptions" value={summary.uses} Icon={TicketCheck} />
    <Metric label="Unique users" value={summary.users} Icon={UsersRound} />
    <Metric label="Promotion redemptions" value={summary.promotionUses} Icon={Megaphone} />
  </dl>;
}

function RowActions({ coupon, canManage, canRecycle, onEdit, onArchive }) {
  const archived = Boolean(coupon.trashed_at);
  const archiveLabel = archived ? 'Restore' : 'Move to Recycle Bin';
  return <div className="flex flex-wrap items-center gap-2">
    {!archived && canManage && <button type="button" title="Edit code" className={discountIconButton} onClick={() => onEdit(coupon)}>
      <Pencil aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Edit code</span>
    </button>}
    {canRecycle && <button type="button" title={archiveLabel} className={discountIconButton} aria-haspopup="dialog"
      onClick={() => onArchive({ coupon, action: archived ? 'restore' : 'trash' })}>
      {archived ? <RotateCcw aria-hidden="true" className="size-4" /> : <Trash2 aria-hidden="true" className="size-4" />}
      <span className="sr-only sm:not-sr-only">{archiveLabel}</span>
    </button>}
    {canRecycle && archived && <PermanentDeleteButton label={`discount ${coupon.code}`} onClick={() => onArchive({ coupon, action: 'purge' })} />}
  </div>;
}

function CouponList({ data, params, archived, onFilter, canRecycle, onArchive }) {
  const [search, setSearch] = useState(params.get('q') || '');
  const listLabel = archived ? 'Archived discount codes' : 'Discount codes';
  return <section aria-label={listLabel} className={`${discountCard} overflow-hidden`}>
    <form className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4 dark:border-zinc-800" onSubmit={(event) => {
      event.preventDefault();
      onFilter({ q: search.trim(), page: null });
    }}>
      <label className="relative min-w-0 basis-40 flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 hidden size-4 text-slate-500 sm:block" />
        <input type="search" aria-label="Search discount codes" placeholder="Search by coupon code" maxLength={48} value={search}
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
    <TableViewport label={`${listLabel} table`} fitContent loading={false}>
      <table className="w-full text-left text-sm">
        <thead className={discountHead}>
          <tr>
            <th scope="col" className="px-4 py-3">Code</th>
            <th scope="col" className="px-3 py-3">Usage</th>
            <th scope="col" className="hidden px-3 py-3 @2xl:table-cell">Schedule</th>
            <th scope="col" className="hidden px-3 py-3 @xl:table-cell">Status</th>
            {archived && canRecycle && <th scope="col" className="px-3 py-3"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className={discountRows}>
          {data.items.map((coupon) => (
            <tr key={coupon.id} className="align-top hover:bg-slate-50 dark:hover:bg-zinc-900">
              <td className="min-w-0 px-4 py-3">
                <Link to={queryLink(params, { coupon: coupon.id })} className="inline-flex items-center gap-1.5 break-all font-bold text-theme-primary hover:underline dark:text-theme-dark-accent">
                  {coupon.code}<ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                </Link>
                <p className={`mt-1 ${discountMuted}`}>{discountValue(coupon)}{coupon.linkedPromotions ? ` · ${coupon.linkedPromotions} linked` : ''}</p>
                <p className={discountMuted}>{DISCOUNT_AUDIENCES[coupon.audience] ?? DISCOUNT_AUDIENCES.everyone}</p>
                <div className="mt-1 @xl:hidden"><DiscountBadge coupon={coupon} /></div>
              </td>
              <td className="min-w-0 px-3 py-3"><UsageMeter used={coupon.used_count} limit={coupon.max_uses} /></td>
              <td className={`hidden px-3 py-3 @2xl:table-cell ${discountMuted}`}>
                {coupon.starts_at && <p>Starts {discountDate(coupon.starts_at)}</p>}
                <p>{coupon.expires_at ? `Expires ${discountDate(coupon.expires_at)}` : 'No expiry'}</p>
              </td>
              <td className="hidden px-3 py-3 @xl:table-cell"><DiscountBadge coupon={coupon} /></td>
              {archived && canRecycle && <td className="px-2 py-3"><RowActions coupon={coupon} canRecycle onArchive={onArchive} /></td>}
            </tr>
          ))}
          {!data.items.length && <tr><td colSpan={archived && canRecycle ? 5 : 4} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-400">No discount codes match this view.</td></tr>}
        </tbody>
      </table>
    </TableViewport>
    <TablePagination label="Discount pages" itemName="code" page={data.page} pageSize={data.pageSize} data={data}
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

function CouponDetails({ data, params, access, onEdit, onArchive, onChanged, revision }) {
  const [recording, setRecording] = useState(false);
  const { coupon, summary, promotions, promotionsUnavailable } = data;
  const unlinkedUses = Math.max(0, coupon.used_count - summary.uses);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackToDiscountCodes params={params} />
        <RowActions coupon={coupon} canManage={access.canManage} canRecycle={access.canRecycle} onEdit={onEdit} onArchive={onArchive} />
      </div>
      <section className={`${discountCard} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-all text-lg font-black sm:text-xl">{coupon.code}</h2>
              <DiscountBadge coupon={coupon} />
            </div>
            <p className={`mt-1 ${discountMuted}`}>Coupon #{coupon.id} · {discountValue(coupon)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" title="Copy code" className={discountIconButton} onClick={async () => {
              try { await navigator.clipboard.writeText(coupon.code); onChanged('Coupon code copied.', false); }
              catch { onChanged('Clipboard unavailable. You can select the code to copy it.', false); }
            }}><Copy aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Copy code</span></button>
            {access.canRedeem && !coupon.trashed_at && !recording && (
              <button type="button" className={discountPrimary} onClick={() => setRecording(true)}><Plus aria-hidden="true" className="size-4" /> Record use</button>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900">
            <dt className={discountMuted}>Eligible accounts</dt>
            <dd className="mt-1 text-sm font-bold">{DISCOUNT_AUDIENCES[coupon.audience] ?? DISCOUNT_AUDIENCES.everyone}</dd>
            {coupon.audience === 'new_users' && <dd className={discountMuted}>Within {coupon.new_user_days} days of sign-up</dd>}
            {coupon.audience === 'selected_users' && <dd className={`break-words ${discountMuted}`}>{coupon.eligible_user_ids?.map((id) => `#${id}`).join(', ')}</dd>}
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Total usage limit</dt><dd className="mt-1"><UsageMeter used={coupon.used_count} limit={coupon.max_uses} /></dd></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Per-user limit</dt><dd className="mt-1 text-sm font-bold">{coupon.max_uses_per_user ?? 'Unlimited'}</dd><dd className={`mt-1 ${discountMuted}`}>{summary.users} tracked {summary.users === 1 ? 'user' : 'users'}</dd></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Validity</dt><dd className="mt-1 text-sm font-bold">{discountDate(coupon.starts_at, 'Starts immediately')}</dd><dd className={`mt-1 ${discountMuted}`}>{coupon.expires_at ? `Expires ${discountDate(coupon.expires_at)}` : 'No expiry'}</dd></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-900"><dt className={discountMuted}>Confirmed redemptions</dt><dd className="mt-1 text-sm font-bold">{formatNumber(summary.uses)}</dd><dd className={`mt-1 ${discountMuted}`}>{formatNumber(summary.promotionUses)} attributed to promotions</dd></div>
        </dl>
        {unlinkedUses > 0 && <p className={discountMuted}>The total includes {formatNumber(unlinkedUses)} earlier uses with no recorded user or promotion details.</p>}
      </section>
      {recording && <RecordRedemptionForm coupon={coupon} promotions={promotions} onCancel={() => setRecording(false)}
        onSaved={() => { setRecording(false); onChanged('Redemption recorded.'); }} />}
      <LinkedPromotions promotions={promotions} unavailable={promotionsUnavailable} canSeePromotions={access.canSeePromotions} />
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
  const [notice, setNotice] = useSuccessNotice();
  const archived = params.get('recycle') === '1';
  const view = params.get('section') === 'redemptions' ? 'redemptions' : 'codes';
  const couponId = params.get('coupon');
  const listQuery = new URLSearchParams({ trashed: archived, page: params.get('page') || 1, pageSize: params.get('size') || 20,
    status: archived ? '' : params.get('status') || '', search: params.get('q') || '' });
  const request = useDiscountData(couponId !== null ? `coupons/${encodeURIComponent(couponId || '0')}` : `coupons?${listQuery}`, revision);
  const access = { canManage, canRecycle, canRedeem, canSeeUsers, canSeeUserBilling, canSeePromotions, canSeeDeleted: canRecycle };
  const navigate = (changes) => setParams(new URLSearchParams(queryLink(params, changes)));
  const changes = (text, refresh = true) => {
    setNotice(text);
    if (refresh) setRevision((value) => value + 1);
  };
  const openEditor = (record = null) => setEditor({ record });

  return (
    <section aria-labelledby="discounts-heading" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="discounts-heading" className="text-2xl font-black tracking-tight sm:text-3xl">Discounts</h1>
          <p className={`mt-1 ${discountMuted}`}>Manage coupon rules and track confirmed uses by customer and promotion.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label="Refresh discounts" title="Refresh discounts" className={discountIconButton} onClick={() => setRevision((value) => value + 1)}>
            <RefreshCw aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Refresh</span>
          </button>
          {couponId === null && view === 'codes' && <RecycleBinToggle active={archived} onClick={() => navigate({ recycle: archived ? null : '1', page: null, status: null, q: null })} />}
          {canManage && !archived && <button type="button" className={discountPrimary} aria-haspopup="dialog" onClick={() => openEditor()}>
            <Plus aria-hidden="true" className="size-4" /> Create discount
          </button>}
        </div>
      </header>
      {notice && <p role="status" className="rounded-xl bg-theme-accent-soft px-4 py-2 text-sm font-semibold text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">{notice}</p>}
      {couponId === null && <nav aria-label="Discount views" className="flex flex-wrap gap-2">
        {[['codes', 'Discount codes'], ['redemptions', 'Redemption history']].map(([id, label]) => (
          <Link key={id} to={queryLink(params, { section: id === 'codes' ? null : id, recycle: null, page: null })}
            aria-current={view === id ? 'page' : undefined}
            className={`${discountButton} bg-white aria-[current=page]:border-theme-primary aria-[current=page]:bg-theme-accent-soft aria-[current=page]:text-theme-primary dark:bg-zinc-900 dark:aria-[current=page]:text-theme-dark-accent`}>
            {label}
          </Link>
        ))}
      </nav>}
      {request.data && couponId === null && <Summary summary={request.data.summary} archived={archived} />}
      {couponId !== null ? (
        request.data ? <CouponDetails key={couponId} data={request.data} params={params} access={access}
          onEdit={openEditor} onArchive={setArchiveTarget} onChanged={changes} revision={revision} />
          : <><BackToDiscountCodes params={params} /><DiscountLoad request={request} label="discount" /></>
      ) : view === 'redemptions' ? <DiscountRedemptions revision={revision} {...access} onChanged={changes} />
        : request.data ? <CouponList key={`${archived}:${params.get('q') || ''}`} data={request.data} params={params} archived={archived}
          onFilter={navigate} canRecycle={canRecycle} onArchive={setArchiveTarget} />
          : <DiscountLoad request={request} label="discount codes" />}
      {canManage && editor && <DiscountEditor record={editor.record} onClose={() => setEditor(null)} onSave={async (fields, id) => {
        const saved = await saveDiscountCode(fields, id);
        if (!id) navigate({ coupon: saved.id, section: null, recycle: null, promotion: null });
        changes('Discount code saved.');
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
