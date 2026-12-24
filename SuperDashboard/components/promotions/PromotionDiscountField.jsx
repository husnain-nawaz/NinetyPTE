import { discountStatus } from '../../../backend/modules/discounts/discountStatus';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { promotionInput, promotionSecondary } from './PromotionEditorLayout';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function PromotionDiscountField({ discountId, options, startsAt, endsAt, onChange }) {
  const { records, loading, error, retry } = options;
  const selected = records.find((discount) => discount.id === discountId);
  const status = selected && discountStatus(selected);
  const expiresAt = selected?.expires_at ? Date.parse(selected.expires_at) : null;
  const expiresDuringPromotion = status === 'Available' && expiresAt != null &&
    (!endsAt || expiresAt <= Date.parse(endsAt));
  const expiresBeforeStart = expiresAt != null && startsAt && expiresAt <= Date.parse(startsAt);

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
      <label className="block max-w-sm space-y-1.5 text-sm font-semibold">
        <span>Linked discount</span>
        <select value={discountId || ''} onChange={(event) => onChange(Number(event.target.value) || null)} className={promotionInput}>
          <option value="">No discount</option>
          {discountId && !selected && <option value={discountId}>Current discount</option>}
          {records.map((discount) => {
            const amount = Number(discount.discount_value).toLocaleString();
            const value = discount.discount_type === 'percent' ? `${amount}% off` : `${amount} fixed`;
            return <option key={discount.id} value={discount.id}>{discount.code} · {value} · {discountStatus(discount)}</option>;
          })}
        </select>
      </label>
      {loading ? (
        <CyanBarsLoader compact label="Loading discounts" />
      ) : error ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
          <button type="button" onClick={retry} className={promotionSecondary}>Retry</button>
        </div>
      ) : (
        <p className="text-xs text-slate-600 dark:text-zinc-400">
          {discountId && !selected ? 'This discount could not be found. Choose another code or unlink it.'
            : !records.length ? 'Create a code in Discounts to link it here.'
              : 'The promotion runs on its own schedule while the linked code is available.'}
        </p>
      )}
      {expiresAt != null && Number.isFinite(expiresAt) && (
        <p className="text-xs text-slate-600 dark:text-zinc-400">Code expiry {dateTime.format(expiresAt)}</p>
      )}
      {(expiresBeforeStart || expiresDuringPromotion || (status && status !== 'Available')) && (
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
          {expiresBeforeStart ? 'This code expires before the promotion starts.'
            : status !== 'Available' ? 'The promotion stays hidden while this code is unavailable.'
              : 'The promotion stops showing when this code expires.'}
        </p>
      )}
    </div>
  );
}
