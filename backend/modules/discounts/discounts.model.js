import { In, IsNull } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { MAX_COMMERCE_INTEGER, readCommerceRecordId } from '../../shared/commerceRecords.js';
import { DISCOUNT_AUDIENCES, DEFAULT_NEW_USER_DAYS, MAX_NEW_USER_DAYS, MAX_SELECTED_DISCOUNT_USERS } from '../../shared/discountAudience.js';
import { isPortalRestricted } from '../../shared/accountAccess.js';
import { discountStatus } from './discountStatus.js';

export function couponError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

let discountSchema;

export async function getDiscountSource() {
  discountSchema ??= ensureTables('promo', ['promo_coupons', 'discount_redemptions']).catch((error) => {
    discountSchema = undefined;
    throw error;
  });
  await discountSchema;
  return getDataSource('promo');
}

export function readDiscountDate(value, label) {
  if (value == null) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime()) && date.getUTCFullYear() >= 1000 && date.toISOString() === value) return date;
  }
  throw couponError(`Choose a valid ${label} date and time.`);
}

function readAudienceFields(audience, newUserDays, eligibleUserIds) {
  if (audience === undefined) return {};
  if (typeof audience !== 'string' || !Object.hasOwn(DISCOUNT_AUDIENCES, audience)) {
    throw couponError('Choose a valid discount audience.');
  }
  const fields = { audience, new_user_days: null, eligible_user_ids: null };
  if (audience === 'new_users') {
    const days = newUserDays ?? DEFAULT_NEW_USER_DAYS;
    if (!Number.isInteger(days) || days < 1 || days > MAX_NEW_USER_DAYS) {
      throw couponError(`Enter an account age limit from 1 to ${MAX_NEW_USER_DAYS} days.`);
    }
    fields.new_user_days = days;
  }
  if (audience === 'selected_users') {
    if (!Array.isArray(eligibleUserIds) || !eligibleUserIds.length || eligibleUserIds.length > MAX_SELECTED_DISCOUNT_USERS) {
      throw couponError(`Enter up to ${MAX_SELECTED_DISCOUNT_USERS} eligible account IDs.`);
    }
    const ids = eligibleUserIds.map(readCommerceRecordId);
    if (ids.includes(null)) throw couponError('Eligible account IDs must be positive whole numbers.');
    fields.eligible_user_ids = [...new Set(ids)].sort((first, second) => first - second);
  }
  return fields;
}

export async function saveAdminCoupon(payload, id = null) {
  const { code, discountType, discountValue, maxUses = null, maxUsesPerUser, startsAt, expiresAt = null, enabled } = payload ?? {};
  const audienceFields = readAudienceFields(payload?.audience, payload?.newUserDays, payload?.eligibleUserIds);
  const normalizedCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const amount = typeof discountValue === 'number' || typeof discountValue === 'string' ? String(discountValue) : '';
  const expiry = readDiscountDate(expiresAt, 'expiry');
  const starts = readDiscountDate(startsAt, 'start');

  if (id === null && !/^[A-Z0-9][A-Z0-9_-]{0,47}$/.test(normalizedCode)) {
    throw couponError('Enter a code using up to 48 letters, numbers, hyphens, or underscores.');
  }
  if (!['percent', 'fixed'].includes(discountType) || !/^\d{1,6}(?:\.\d{1,2})?$/.test(amount)
    || Number(amount) <= 0 || (discountType === 'percent' && Number(amount) > 100)) {
    throw couponError('Enter a positive discount with up to 2 decimal places. Percent discounts can be up to 100%.');
  }
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses <= 0 || maxUses > MAX_COMMERCE_INTEGER)) {
    throw couponError('Enter a positive whole usage limit or leave it blank.');
  }
  if (maxUsesPerUser != null && (!Number.isInteger(maxUsesPerUser) || maxUsesPerUser <= 0 || maxUsesPerUser > MAX_COMMERCE_INTEGER)) {
    throw couponError('Enter a positive whole limit per user or leave it blank.');
  }
  if (typeof enabled !== 'boolean') throw couponError('Choose whether the discount is enabled.');

  const fields = {
    ...audienceFields,
    discount_type: discountType, discount_value: amount, max_uses: maxUses, expires_at: expiry, is_active: enabled ? 1 : 0,
    ...(startsAt !== undefined && { starts_at: starts }),
    ...(maxUsesPerUser !== undefined && { max_uses_per_user: maxUsesPerUser }),
    ...(id === null && maxUsesPerUser === undefined && { max_uses_per_user: 1 }),
    ...(audienceFields.audience === 'new_users' && { max_uses_per_user: 1 }),
  };
  const source = await getDiscountSource();
  if (id !== null) {
    return source.transaction(async (manager) => {
      const coupons = manager.getRepository('promo_coupons');
      const where = { id, trashed_at: IsNull() };
      const existing = await coupons.findOne({ where, lock: { mode: 'pessimistic_write' } });
      if (!existing) throw couponError('Discount code not found.', 404);
      const effectiveStart = startsAt === undefined ? existing.starts_at : starts;
      if (effectiveStart && expiry && effectiveStart >= expiry) throw couponError('Expiry must be later than the start date.');
      await coupons.update(where, fields);
      return { id };
    });
  }
  if (starts && expiry && starts >= expiry) throw couponError('Expiry must be later than the start date.');
  try {
    const result = await source.getRepository('promo_coupons').insert({ code: normalizedCode, ...fields });
    return { id: result.identifiers[0].id };
  } catch (error) {
    if ((error.driverError?.code || error.code) === 'ER_DUP_ENTRY') {
      throw couponError('A discount with this code already exists.', 409);
    }
    throw error;
  }
}

export async function readPromotionDiscounts(ids) {
  if (ids?.length === 0) return [];
  const source = await getDiscountSource();
  return source.getRepository('promo_coupons').find({
    select: {
      id: true, code: true, discount_type: true, discount_value: true,
      is_active: true, starts_at: true, expires_at: true, max_uses: true, used_count: true, audience: true,
    },
    where: { ...(ids && { id: In(ids) }), trashed_at: IsNull() },
    order: { code: 'ASC' },
  });
}

export function normalizeDiscountCode(code) {
  const normalized = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return /^[A-Z0-9][A-Z0-9_-]{0,47}$/.test(normalized) ? normalized : null;
}

async function priorPlanPurchase(accountId, audience, at, paymentId) {
  const billing = await getDataSource('billing');
  const history = billing.getRepository('payment_transactions').createQueryBuilder('payment')
    .innerJoin('subscription_plans', 'plan', 'plan.plan_code = payment.plan_code')
    .where('payment.user_id = :accountId', { accountId })
    .andWhere('UNIX_TIMESTAMP(payment.created_at) <= :at', { at: Math.floor(at.getTime() / 1000) })
    .andWhere('payment.status IN (:...statuses)', { statuses: audience === 'new_users' ? ['paid', 'refunded'] : ['paid'] })
    .andWhere('payment.amount > 0');
  if (paymentId) history.andWhere('payment.id <> :paymentId', { paymentId });
  return history.getExists();
}

async function accountCreatedAt(accountId) {
  const auth = await getDataSource('auth');
  const row = await auth.getRepository('User').createQueryBuilder('user')
    .select('UNIX_TIMESTAMP(user.created_at)', 'epoch')
    .where('user.id = :accountId', { accountId }).getRawOne();
  return row?.epoch == null ? NaN : Number(row.epoch) * 1000;
}

export async function assertDiscountAccountEligibility(coupon, account, manager, { at = new Date(), paymentId } = {}) {
  const audience = coupon.audience;
  if (!account || isPortalRestricted(account, 'student') || !Object.hasOwn(DISCOUNT_AUDIENCES, audience)) {
    throw couponError('This account is not eligible for the discount.', 403);
  }
  if (audience === 'selected_users' && !coupon.eligible_user_ids?.includes(account.id)) {
    throw couponError('This code is only available to selected accounts.', 403);
  }
  const ledger = manager.getRepository('discount_redemptions');
  if (audience === 'new_users') {
    const age = at.getTime() - await accountCreatedAt(account.id);
    if (!Number.isFinite(age) || !coupon.new_user_days || age < 0 || age >= coupon.new_user_days * 86_400_000 ||
        await priorPlanPurchase(account.id, audience, at, paymentId)) {
      throw couponError('This code is only available to new accounts before their first plan purchase.', 403);
    }
    if (await ledger.existsBy({ welcome_user_id: account.id })) {
      throw couponError('This account has already used a new-user discount.', 409);
    }
  }
  if (audience === 'returning_buyers' && !await priorPlanPurchase(account.id, audience, at, paymentId)) {
    throw couponError('This code requires a previous paid subscription plan.', 403);
  }
  const perUserLimit = audience === 'new_users' ? 1 : coupon.max_uses_per_user;
  if (perUserLimit != null && await ledger.countBy({ coupon_id: coupon.id, user_id: account.id, voided_at: IsNull() }) >= perUserLimit) {
    throw couponError('This account has reached the usage limit for this code.', 409);
  }
}

export async function validatePromoCoupon(code, account) {
  const normalized = normalizeDiscountCode(code);
  if (!normalized) throw couponError('Enter a valid discount code.');
  const source = await getDiscountSource();
  const coupon = await source.getRepository('promo_coupons').findOneBy({ code: normalized, trashed_at: IsNull() });
  if (!coupon || discountStatus(coupon) !== 'Available') throw couponError('This discount code is unavailable.', 404);
  if (coupon.audience === 'selected_users' && !coupon.eligible_user_ids?.includes(account?.id)) {
    throw couponError('This discount code is unavailable.', 404);
  }
  await assertDiscountAccountEligibility(coupon, account, source.manager);
  return coupon;
}
