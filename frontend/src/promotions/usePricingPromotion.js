import { useEffect, useMemo, useState } from 'react';
import { subscriptionRequest } from '../../../PTEDashboard/shared/subscription/subscriptionApi.js';
import { useStoredAuthUser } from '../hooks/useStoredAuthUser.js';
import { usePromotions } from './promoContext.js';
import { matchesPromoAudience, matchesPromoCountry, matchesPromoDiscount, matchesPromoSchedule } from './promoPresets.js';

const ineligibleStatuses = new Set([403, 404, 409]);
const unavailableMessage = 'This promotion is no longer available for your order.';

async function checkPricingCoupons(terms, signal) {
  let error;
  for (const [promotionId] of terms) {
    signal.throwIfAborted();
    try {
      const discount = await subscriptionRequest('/api/promo/coupons/validate', { promotionId }, signal);
      return { discount };
    } catch (failure) {
      if (!ineligibleStatuses.has(failure.status)) throw failure;
      error = failure.message;
    }
  }
  return { error };
}

export default function usePricingPromotion(requestedId = null) {
  const user = useStoredAuthUser();
  const userId = user?.id;
  const { promotions, initialPromotionsPending, visitorCountry, refreshWebsitePromotions } = usePromotions();
  const [clock, setClock] = useState(() => new Date());
  const [checked, setChecked] = useState(null);

  useEffect(() => {
    const midnight = new Date(clock);
    midnight.setUTCHours(19, 0, 0, 0);
    if (midnight <= clock) midnight.setUTCDate(midnight.getUTCDate() + 1);
    const dates = promotions.filter(({ enabled, discountId }) => enabled && discountId)
      .flatMap(({ startsAt, endsAt, discount }) =>
        [Date.parse(startsAt), Date.parse(endsAt) + 1, Date.parse(discount?.expiresAt)])
      .filter((date) => date > clock.getTime());
    const timeout = window.setTimeout(() => setClock(new Date()), Math.max(0, Math.min(midnight.getTime(), ...dates) - Date.now()));
    const refreshClock = () => setClock(new Date());
    window.addEventListener('focus', refreshClock);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('focus', refreshClock);
    };
  }, [promotions, clock]);

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.visibilityState === 'visible') refreshWebsitePromotions({ signal: controller.signal });
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [refreshWebsitePromotions]);

  const candidates = useMemo(() => promotions
    .filter((promo) => promo.enabled && promo.discountId && Number(promo.discount?.discountValue) > 0)
    // Placement and page targeting govern banners. Pricing follows the campaign's audience, region and schedule.
    .filter((promo) => requestedId ? promo.id === requestedId : matchesPromoAudience(promo, user))
    .filter((promo) => matchesPromoCountry(promo, visitorCountry) && matchesPromoSchedule(promo, clock) && matchesPromoDiscount(promo, clock))
    .sort((a, b) => Number(b.countryScope === 'specific') - Number(a.countryScope === 'specific') || a.priority - b.priority),
  [promotions, requestedId, user, visitorCountry, clock]);
  const couponTerms = JSON.stringify(requestedId ? [[requestedId, null]] : candidates.map(({ id, discount }) =>
    [id, discount.code, discount.discountType, discount.discountValue]));
  const waitingForCatalog = initialPromotionsPending && !requestedId;

  useEffect(() => {
    if (!userId || waitingForCatalog || couponTerms === '[]') return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
    checkPricingCoupons(JSON.parse(couponTerms), signal)
      .then((result) => {
        if (!controller.signal.aborted) setChecked({ userId, couponTerms, ...result });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setChecked({ userId, couponTerms, error: error.message });
      });
    return () => controller.abort();
  }, [userId, couponTerms, waitingForCatalog]);

  if (!userId) return {
    promotion: initialPromotionsPending ? null : candidates[0] ?? null,
    pending: initialPromotionsPending,
    error: '',
  };

  const result = couponTerms !== '[]' && checked?.userId === userId && checked?.couponTerms === couponTerms ? checked : null;
  const pending = waitingForCatalog || (couponTerms !== '[]' && !result);
  const match = candidates.find(({ id }) => id === result?.discount?.promotionId) ??
    (requestedId && result?.discount ? { id: requestedId, name: result.discount.promotionName } : null);
  return {
    promotion: match ? { ...match, discount: { ...match.discount, ...result.discount } } : null,
    pending,
    error: requestedId && !pending && !match ? result?.error || unavailableMessage : '',
  };
}
