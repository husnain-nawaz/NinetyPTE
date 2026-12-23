import { useEffect, useState } from 'react';
import { LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { discountStatus } from '../../../backend/modules/discounts/discountStatus';
import { formatDateTime } from '../UserIdentity';
import { recordNumber } from '../commerce/recordDisplay';
import { fetchDiscountWorkspace } from './discountApi';

export const discountCard = 'rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]';
export const discountButton = 'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-theme-primary disabled:opacity-50 dark:border-zinc-700';
export const discountIconButton = `${discountButton} shrink-0 justify-center max-sm:size-11 max-sm:px-0`;
export const discountPrimary = 'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl bg-theme-primary px-3.5 py-2 text-sm font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-50';
export const discountMuted = 'text-xs text-slate-600 dark:text-zinc-400';
export const discountInput = 'min-h-9 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900';
export const discountHead = 'sticky top-0 bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-zinc-900 dark:text-zinc-300';
export const discountRows = 'divide-y divide-slate-100 dark:divide-zinc-800';
export const formatNumber = (value) => value == null ? '—' : recordNumber.format(value);
export const discountValue = (row) => `${formatNumber(row.discount_value)}${row.discount_type === 'percent' ? '%' : ' fixed'}`;
export const discountDate = (value, empty = '—') => value ? formatDateTime(value) : empty;

export function useDiscountData(resource, revision = 0) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const key = `${resource}:${revision}:${retry}`;
  useEffect(() => {
    if (!resource) return;
    const controller = new AbortController();
    fetchDiscountWorkspace(resource, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ key, data });
    }, (error) => {
      if (!controller.signal.aborted) setResult({ key, error });
    });
    return () => controller.abort();
  }, [key, resource]);
  return { ...(result?.key === key ? result : { loading: true }), refresh: () => setRetry((value) => value + 1) };
}

export function DiscountLoad({ request, label }) {
  if (request.error) return (
    <div className={`${discountCard} space-y-2 p-4`}>
      <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{request.error.message}</p>
      <button type="button" className={discountButton} onClick={request.refresh}>Retry</button>
    </div>
  );
  return <LoadingSkeleton label={`Loading ${label}`} className={`${discountCard} space-y-3 p-4`}>
    <Shimmer className="h-5 w-32" /><Shimmer className="h-12 w-full" /><Shimmer className="h-12 w-full" />
  </LoadingSkeleton>;
}

export function DiscountBadge({ status, coupon }) {
  const label = status || (coupon.trashed_at ? 'Archived' : discountStatus(coupon));
  const tone = ['Available', 'Confirmed', 'Active'].includes(label)
    ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
    : ['Expired', 'Usage limit reached', 'Voided'].includes(label)
      ? 'bg-amber-500/10 text-amber-900 dark:text-amber-300'
      : label === 'Scheduled' ? 'bg-theme-accent-soft text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent'
        : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300';
  return <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{label}</span>;
}

export function UsageMeter({ used, limit }) {
  const available = limit == null ? null : Math.max(0, limit - used);
  return <div className="min-w-0 space-y-1">
    <p className="break-words text-sm font-semibold tabular-nums">{formatNumber(used)} / {limit == null ? 'Unlimited' : formatNumber(limit)}</p>
    {limit != null && (
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800"
        role="meter" aria-label="Discount usage" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)}
        aria-valuetext={`${used} used out of ${limit}, ${available} remaining`}>
        <div className="h-full rounded-full bg-theme-primary dark:bg-theme-dark-accent"
          style={{ width: `${Math.min(100, used / Math.max(1, limit) * 100)}%` }} />
      </div>
    )}
    <p className={discountMuted}>{available == null ? 'No total limit' : `${formatNumber(available)} remaining`}</p>
  </div>;
}
