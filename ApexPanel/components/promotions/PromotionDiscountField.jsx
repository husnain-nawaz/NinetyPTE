import { SYSTEM_DISCOUNTS } from '../../../backend/shared/systemDiscounts';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { promotionInput, promotionSecondary } from './PromotionEditorLayout';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function PromotionDiscountField({ discountId, options, startsAt, endsAt, onChange, optional = false }) {
  const { records, loading, error, retry } = options;
  const selected = records.find((discount) => discount.id === discountId);
  const expiresAt = selected?.expires_at ? Date.parse(selected.expires_at) : null;
  const expiresDuringPromotion = expiresAt != null &&
    (!endsAt || expiresAt <= Date.parse(endsAt));
  const expiresBeforeStart = expiresAt != null && startsAt && expiresAt <= Date.parse(startsAt);

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
      <label className="block max-w-sm space-y-1.5 text-sm font-semibold">
        <span>Linked discount{optional ? ' (optional)' : ''}</span>
        <select value={selected?.id ?? ''} onChange={(event) => onChange(Number(event.target.value) || null)} className={promotionInput}>
          <option value="">{optional ? 'No discount' : 'Select a discount'}</option>
          {records.map((discount) => {
            const amount = Number(discount.discount_value).toLocaleString();
            const value = discount.discount_type === 'percent' ? `${amount}% off` : `${amount} fixed`;
            const name = SYSTEM_DISCOUNTS[discount.system_key]?.name ?? discount.code;
            return <option key={discount.id} value={discount.id}>{name} · {value}</option>;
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
        <div className="text-xs text-slate-600 dark:text-zinc-400">
          {discountId && !selected ? (
            <p>The saved discount is unavailable. Choose an active discount or <button type="button" className="font-semibold underline" onClick={() => onChange(null)}>remove the link</button>.</p>
          ) : <p>{!records.length ? 'Activate a discount in Discounts to link it here.'
            : selected?.system_key ? 'This offer appears to eligible student accounts. Use Preview to check the banner in ApexPanel.'
              : optional ? 'A linked code must be available for this announcement to show.'
                : 'Choose an active discount before publishing.'}</p>}
        </div>
      )}
      {expiresAt != null && Number.isFinite(expiresAt) && (
        <p className="text-xs text-slate-600 dark:text-zinc-400">Code expiry {dateTime.format(expiresAt)}</p>
      )}
      {(expiresBeforeStart || expiresDuringPromotion) && (
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
          {expiresBeforeStart ? 'This code expires before the promotion starts.' : 'The promotion stops showing when this code expires.'}
        </p>
      )}
    </div>
  );
}
