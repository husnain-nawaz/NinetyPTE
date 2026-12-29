import { matchesPromotionSchedule } from '../../shared/promotionSchedule.js';
import { findUiControlByKey } from '../ui-control/uiControl.model.js';

export async function readDiscountPromotions() {
  return findUiControlByKey('site_promotions');
}

export function findActiveDiscountPromotion(control, discountId, { at = new Date(), countryCode, promotionId } = {}) {
  if (!control?.isEnabled) return null;
  return (control.config?.promotions ?? [])
    .filter((promotion) => Number(promotion.discountId) === discountId && promotion.enabled &&
      (!promotionId || promotion.id === promotionId) &&
      (promotion.countryScope !== 'specific' || promotion.targetCountries?.includes(countryCode)) &&
      matchesPromotionSchedule(promotion, at))
    .sort((a, b) => Number(b.countryScope === 'specific') - Number(a.countryScope === 'specific') || a.priority - b.priority)[0] ?? null;
}
