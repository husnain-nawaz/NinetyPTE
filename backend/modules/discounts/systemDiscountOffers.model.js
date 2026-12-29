import { IsNull, Not } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { CHECKOUT_PRICES_PKR } from '../../shared/subscriptionCheckout.js';
import {
  SYSTEM_DISCOUNTS, SYSTEM_OFFER_ACTIVITY_WINDOW_DAYS, SYSTEM_OFFER_COOLDOWN_DAYS,
  SYSTEM_OFFER_MAX_IMPRESSIONS, SYSTEM_OFFER_PRACTICE_DAYS, SYSTEM_OFFER_WINDOW_DAYS,
} from '../../shared/systemDiscounts.js';
import { assertDiscountAccountEligibility, couponError, getDiscountSource } from './discounts.model.js';
import { discountStatus } from './discountStatus.js';
import { findActiveDiscountPromotion, readDiscountPromotions } from './discountPromotions.model.js';

const DAY_MS = 86_400_000;

async function hasRecentPractice(accountId, at) {
  const source = await getDataSource('aiEval');
  const row = await source.getRepository('ai_evaluations').createQueryBuilder('activity')
    .select('COUNT(DISTINCT FLOOR(UNIX_TIMESTAMP(activity.created_at) / 86400))', 'days')
    .where('activity.user_id = :accountId', { accountId })
    .andWhere('UNIX_TIMESTAMP(activity.created_at) BETWEEN :since AND :now', {
      since: Math.floor(at.getTime() / 1000) - SYSTEM_OFFER_ACTIVITY_WINDOW_DAYS * 86_400,
      now: Math.floor(at.getTime() / 1000),
    }).getRawOne().catch(error => {
      if ((error.driverError?.code ?? error.code) === 'ER_NO_SUCH_TABLE') return null;
      throw error;
    });
  return Number(row?.days) >= SYSTEM_OFFER_PRACTICE_DAYS;
}

async function expiredPaidPlan(billing, accountId, at, paymentId) {
  const subscriptions = billing.getRepository('user_subscriptions');
  const history = subscriptions.createQueryBuilder('subscription')
    .where('subscription.user_id = :accountId', { accountId })
    .andWhere('UNIX_TIMESTAMP(subscription.created_at) <= :epoch', { epoch: Math.floor(at.getTime() / 1000) });
  const [hasCurrent, expired] = await Promise.all([
    history.clone().andWhere("subscription.status = 'active' AND subscription.expires_at > :at", { at }).getExists(),
    history.clone().andWhere("subscription.status IN ('active', 'expired')")
      .andWhere('subscription.expires_at <= :at AND subscription.expires_at > :since', {
        at, since: new Date(at.getTime() - SYSTEM_OFFER_WINDOW_DAYS * DAY_MS),
      }).orderBy('subscription.expires_at', 'DESC').addOrderBy('subscription.id', 'DESC').getOne(),
  ]);
  if (hasCurrent || !expired) return null;

  const paidPlans = billing.getRepository('payment_transactions').createQueryBuilder('payment')
    .innerJoin('subscription_plans', 'plan', 'plan.plan_code = payment.plan_code')
    .where("payment.user_id = :accountId AND payment.status = 'paid' AND payment.amount > 0", { accountId })
    .setParameter('expiry', Math.floor(expired.expires_at.getTime() / 1000));
  if (paymentId) paidPlans.andWhere('payment.id <> :paymentId', { paymentId });
  const [wasPaid, alreadyRenewed] = await Promise.all([
    paidPlans.clone().andWhere('payment.plan_code = :plan AND UNIX_TIMESTAMP(payment.created_at) <= :expiry', { plan: expired.plan_code }).getExists(),
    paidPlans.clone().andWhere('UNIX_TIMESTAMP(payment.created_at) > :expiry AND UNIX_TIMESTAMP(payment.created_at) <= :now', {
      now: Math.floor(at.getTime() / 1000),
    }).getExists(),
  ]);
  return wasPaid && !alreadyRenewed ? expired : null;
}

async function eligiblePlans(coupon, account, manager, options) {
  if (discountStatus(coupon, options.at.getTime()) !== 'Available') throw couponError('This offer is unavailable.', 404);
  await assertDiscountAccountEligibility(coupon, account, manager, options);
  const billing = await getDataSource('billing');
  const plans = billing.getRepository('subscription_plans');
  const previous = coupon.system_key === 'renewal' ? await expiredPaidPlan(billing, account.id, options.at, options.paymentId) : null;
  if (coupon.system_key === 'renewal' && !previous) throw couponError('This offer requires a paid plan that recently expired.', 403);
  const minimumDays = previous ? (await plans.findOneBy({ plan_code: previous.plan_code }))?.duration_days : 0;
  const active = await plans.find({ select: { plan_code: true, duration_days: true }, where: { is_active: 1 }, order: { duration_days: 'ASC' } });
  const planCodes = active.filter(({ duration_days, plan_code }) => duration_days >= minimumDays && Object.hasOwn(CHECKOUT_PRICES_PKR, plan_code))
    .map(({ plan_code }) => plan_code);
  if (!planCodes.length) throw couponError('No plans are currently available for this offer.', 404);
  return { subscriptionId: previous?.id ?? 0, planCodes };
}

function offerSummary(offer, coupon, plans, promotion) {
  return {
    offerId: offer.id, name: SYSTEM_DISCOUNTS[coupon.system_key].name,
    discountType: coupon.discount_type, discountValue: coupon.discount_value, planCodes: plans.planCodes,
    promotionId: promotion?.id ?? null,
    recommendedPlanCode: plans.planCodes.includes(offer.recommended_plan_code) ? offer.recommended_plan_code : plans.planCodes[0],
  };
}

export async function claimSystemDiscountOffer(account, { reminder = true, countryCode, promotionId } = {}) {
  if (account.role === 'superadmin') return null;
  const source = await getDiscountSource();
  const coupons = await source.getRepository('promo_coupons').findBy({ is_active: 1, system_key: Not(IsNull()), trashed_at: IsNull() });
  const now = new Date();
  const available = coupons.filter((coupon) => discountStatus(coupon, now.getTime()) === 'Available');
  if (!available.length) return null;
  const control = await readDiscountPromotions();
  const linked = available.map((coupon) => ({ coupon, promotion: findActiveDiscountPromotion(control, coupon.id, { at: now, countryCode, promotionId }) }))
    .filter(({ promotion }) => promotion);
  if (!linked.length || (reminder && !await hasRecentPractice(account.id, now))) return null;
  const offers = source.getRepository('system_discount_offers');
  const nextDisplay = new Date(now.getTime() - SYSTEM_OFFER_COOLDOWN_DAYS * DAY_MS);
  const recent = reminder && await offers.createQueryBuilder('offer').where('offer.user_id = :userId AND offer.last_shown_at > :nextDisplay', { userId: account.id, nextDisplay }).getExists();
  if (recent) return null;
  for (const { coupon, promotion } of linked) {
    if (reminder && await offers.existsBy({ user_id: account.id, coupon_id: coupon.id, dismissed_at: Not(IsNull()) })) continue;
    let plans;
    try {
      plans = await eligiblePlans(coupon, account, source.manager, { at: now });
    } catch (error) {
      if (error.statusCode >= 400 && error.statusCode < 500) continue;
      throw error;
    }
    const key = { user_id: account.id, coupon_id: coupon.id, subscription_id: plans.subscriptionId };
    let offer = await offers.findOneBy(key);
    if (!offer) {
      const planIndex = coupon.system_key === 'renewal' ? Math.floor(Math.random() * plans.planCodes.length) : 0;
      await offers.createQueryBuilder().insert().values({ ...key, recommended_plan_code: plans.planCodes[planIndex] }).orIgnore().updateEntity(false).execute();
      offer = await offers.findOneByOrFail(key);
    }
    if (await source.getRepository('discount_redemptions').existsBy({ offer_id: offer.id, voided_at: IsNull() })) continue;
    if (!reminder) return offerSummary(offer, coupon, plans, promotion);
    const claimed = await offers.createQueryBuilder().update().set({ last_shown_at: now, impressions: () => 'impressions + 1' })
      .where('id = :id AND dismissed_at IS NULL AND impressions < :limit', { id: offer.id, limit: SYSTEM_OFFER_MAX_IMPRESSIONS })
      .andWhere('(last_shown_at IS NULL OR last_shown_at <= :nextDisplay)', { nextDisplay }).execute();
    if (claimed.affected) return offerSummary(offer, coupon, plans, promotion);
  }
  return null;
}

export async function readSystemDiscountOffer(account, id, { manager, coupon, planCode, at = new Date(), paymentId, countryCode, promotionId } = {}) {
  manager ??= (await getDiscountSource()).manager;
  const assignment = await manager.getRepository('system_discount_offers').findOneBy({ id, user_id: account.id });
  if (!assignment) throw couponError('This offer is unavailable.', 404);
  coupon ??= await manager.getRepository('promo_coupons').findOneBy({ id: assignment.coupon_id, trashed_at: IsNull() });
  if (!coupon?.system_key || coupon.id !== assignment.coupon_id) throw couponError('This offer is unavailable.', 404);
  const promotion = paymentId ? null : findActiveDiscountPromotion(await readDiscountPromotions(), coupon.id, { at, countryCode, promotionId });
  if (!paymentId && !promotion) throw couponError('This offer has no active promotion for this order.', 404);
  const plans = await eligiblePlans(coupon, account, manager, { at, paymentId });
  if (assignment.subscription_id !== plans.subscriptionId) throw couponError('This offer does not apply to the current subscription.', 409);
  if (planCode && !plans.planCodes.includes(planCode)) throw couponError('Choose an eligible plan to use this offer.', 403);
  if (await manager.getRepository('discount_redemptions').existsBy({ offer_id: id, voided_at: IsNull() })) {
    throw couponError('This offer has already been used.', 409);
  }
  return { coupon, promotion, summary: offerSummary(assignment, coupon, plans, promotion) };
}

export async function dismissSystemDiscountOffer(account, id) {
  const source = await getDiscountSource();
  const offers = source.getRepository('system_discount_offers');
  const offer = await offers.findOneBy({ id, user_id: account.id });
  if (!offer) throw couponError('This offer is unavailable.', 404);
  if (!offer.dismissed_at) await offers.update({ id, user_id: account.id, dismissed_at: IsNull() }, { dismissed_at: new Date() });
}
