import { matchesPromotionSchedule } from '../../shared/promotionSchedule.js';
import { readPromotionDiscounts, validatePromoCoupon } from './discounts.model.js';
import { discountStatus } from './discountStatus.js';
import { claimSystemDiscountOffer } from './systemDiscountOffers.model.js';

export async function readActivePromotionDiscounts(promotions) {
  const ids = [...new Set(promotions.map(({ discountId }) => discountId).filter(Boolean))];
  const records = await readPromotionDiscounts(ids);
  return new Map(records.filter((coupon) => discountStatus(coupon) === 'Available').map((coupon) => [coupon.id, coupon]));
}

export function promotionDiscountDetails(coupon, { includeCode = false, offerId = null } = {}) {
  return {
    code: includeCode ? coupon.code : null,
    systemKey: coupon.system_key,
    discountType: coupon.discount_type,
    discountValue: coupon.discount_value,
    expiresAt: coupon.expires_at,
    offerId,
  };
}

export async function readEligiblePromotionDiscounts(account, promotions, discounts, { countryCode } = {}) {
  const now = new Date();
  const active = promotions.filter((promotion) => promotion.enabled && promotion.audience !== 'guests' && discounts.has(promotion.discountId) &&
    (promotion.countryScope !== 'specific' || promotion.targetCountries?.includes(countryCode)) &&
    matchesPromotionSchedule(promotion, now));
  const terms = await Promise.all(active.map(async ({ id, discountId }) => {
    const coupon = discounts.get(discountId);
    const selection = { countryCode, promotionId: id };
    try {
      if (coupon.system_key) {
        const offer = await claimSystemDiscountOffer(account, { ...selection, reminder: false });
        return offer && { id, discountId, discount: promotionDiscountDetails(coupon, { offerId: offer.offerId }) };
      }
      const validated = await validatePromoCoupon(coupon.code, account, selection);
      return { id, discountId, discount: promotionDiscountDetails(validated, { includeCode: true }) };
    } catch (error) {
      if (error.statusCode >= 400 && error.statusCode < 500) return null;
      throw error;
    }
  }));
  return terms.filter(Boolean);
}
