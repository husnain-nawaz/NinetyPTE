import { Tag } from 'lucide-react';
import PromotionDiscountCode from './PromotionDiscountCode.jsx';

const eligibility = {
  new_users: 'For eligible new customers',
  returning_buyers: 'For returning subscription customers',
};

export default function PricingPromotionNotice({ promotion, children }) {
  const { discount, name } = promotion;
  const value = Number(discount.discountValue);
  const savings = discount.discountType === 'percent' ? `${value}% off` : `PKR ${value.toLocaleString('en-PK')} off`;

  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-teal-950">
      <div className="flex items-start gap-2.5">
        <Tag aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-teal-700" />
        <div>
          <p className="text-sm font-bold">{name} · {savings}</p>
          {eligibility[discount.audience] && <p className="mt-0.5 text-xs">{eligibility[discount.audience]}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <PromotionDiscountCode discount={discount} />
        {children}
      </div>
    </div>
  );
}
