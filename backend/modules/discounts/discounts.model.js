import { randomUUID } from 'node:crypto';
import { In, IsNull } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { MAX_COMMERCE_INTEGER, readCommerceRecordId } from '../../shared/commerceRecords.js';
import { DISCOUNT_AUDIENCES, DEFAULT_NEW_USER_DAYS, MAX_NEW_USER_DAYS, MAX_SELECTED_DISCOUNT_USERS } from '../../shared/discountAudience.js';
import { isPortalRestricted } from '../../shared/accountAccess.js';
import { accountKeyFromNumber, accountNumberFor } from '../../shared/accountNumber.js';
import { loadAccountNumbers, loadActiveAccountNumbers } from '../auth/accountNumbers.model.js';
import { SYSTEM_DISCOUNTS, SYSTEM_DISCOUNT_CODE_PREFIX, SYSTEM_OFFER_WINDOW_DAYS } from '../../shared/systemDiscounts.js';
import { findActiveDiscountPromotion, readDiscountPromotions } from './discountPromotions.model.js';
import { discountStatus } from './discountStatus.js';
import { hasUsedDiscount, readDiscountAccountScope } from './discountUsage.model.js';

export function couponError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

let discountSchema;

export async function getDiscountSource() {
  discountSchema ??= initializeDiscounts().catch((error) => {
    discountSchema = undefined;
    throw error;
  });
  return discountSchema;
}

async function initializeDiscounts() {
  await ensureTables('promo', ['promo_coupons', 'discount_code_reservations', 'discount_redemptions', 'system_discount_offers']);
  const source = await getDataSource('promo');
  const coupons = source.getRepository('promo_coupons');
  const existing = await coupons.find({ select: { system_key: true, discount_value: true }, where: { system_key: In(Object.keys(SYSTEM_DISCOUNTS)) } });
  const savedValues = new Map(existing.map(({ system_key, discount_value }) => [system_key, discount_value]));
  const missing = Object.entries(SYSTEM_DISCOUNTS).filter(([key]) => !savedValues.has(key));
  if (missing.length) {
    await coupons.createQueryBuilder().insert().values(missing.map(([key, preset]) => ({
      code: `${SYSTEM_DISCOUNT_CODE_PREFIX}${key.toUpperCase()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      system_key: key, audience: preset.audience, discount_type: 'percent', discount_value: preset.percent,
      new_user_days: key === 'welcome' ? SYSTEM_OFFER_WINDOW_DAYS : null,
      max_uses_per_user: 1, is_active: 0, is_draft: 1,
    }))).orIgnore().updateEntity(false).execute();
  }
  for (const [key, value] of savedValues) {
    if (Number(value) !== Number(SYSTEM_DISCOUNTS[key].percent)) {
      await coupons.update({ system_key: key }, { discount_value: SYSTEM_DISCOUNTS[key].percent });
    }
  }
  await coupons.createQueryBuilder().update().set({ max_uses_per_user: 1 })
    .where('trashed_at IS NULL AND (max_uses_per_user IS NULL OR max_uses_per_user <> 1)').execute();
  return source;
}

export function readDiscountDate(value, label) {
  if (value == null) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime()) && date.getUTCFullYear() >= 1000 && date.toISOString() === value) return date;
  }
  throw couponError(`Choose a valid ${label} date and time.`);
}

function readAudienceFields(audience, newUserDays, eligibleUserIds, eligibleAccountNumbers) {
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
    if (eligibleAccountNumbers !== undefined) {
      if (!Array.isArray(eligibleAccountNumbers) || !eligibleAccountNumbers.length || eligibleAccountNumbers.length > MAX_SELECTED_DISCOUNT_USERS ||
          eligibleAccountNumbers.some(number => !accountKeyFromNumber(number))) {
        throw couponError(`Enter up to ${MAX_SELECTED_DISCOUNT_USERS} valid account numbers.`);
      }
      fields.eligible_user_ids = [...new Set(eligibleAccountNumbers.map(number => String(number).trim().replace(/^#/, '')))].sort();
      return fields;
    }
    if (!Array.isArray(eligibleUserIds) || !eligibleUserIds.length || eligibleUserIds.length > MAX_SELECTED_DISCOUNT_USERS) {
      throw couponError(`Enter up to ${MAX_SELECTED_DISCOUNT_USERS} eligible account IDs.`);
    }
    const ids = eligibleUserIds.map(readCommerceRecordId);
    if (ids.includes(null)) throw couponError('Eligible account IDs must be positive whole numbers.');
    fields.eligible_user_ids = [...new Set(ids)].sort((first, second) => first - second);
  }
  return fields;
}

export async function resolveEligibleAccountNumbers(targets = []) {
  const legacyIds = targets.filter(readCommerceRecordId);
  const numbers = await loadAccountNumbers(legacyIds);
  return [...new Set(targets.map(target => accountKeyFromNumber(target) ? String(target) :
    numbers.get(Number(target)) ?? accountNumberFor({ id: target })).filter(Boolean))];
}

async function validateEligibleAccountNumbers(targets, previousTargets) {
  const active = await loadActiveAccountNumbers(targets);
  if (targets.every(number => active.has(number))) return;
  const previous = new Set(await resolveEligibleAccountNumbers(previousTargets));
  if (targets.some(number => !active.has(number) && !previous.has(number))) {
    throw couponError('One or more account numbers do not belong to active accounts.');
  }
}

async function selectedAudienceIncludes(coupon, account) {
  if (!account) return false;
  const targets = coupon.eligible_user_ids ?? [];
  if (targets.includes(account.id) || targets.includes(account.accountNumber)) return true;
  return Boolean(account.accountNumber && (await resolveEligibleAccountNumbers(targets)).includes(account.accountNumber));
}

export async function saveAdminCoupon(payload, id = null) {
  const { code, discountType, discountValue, maxUses = null, startsAt, expiresAt = null } = payload ?? {};
  const audienceFields = readAudienceFields(payload?.audience, payload?.newUserDays, payload?.eligibleUserIds, payload?.eligibleAccountNumbers);
  const selectedNumbers = payload?.eligibleAccountNumbers !== undefined ? audienceFields.eligible_user_ids : null;
  const normalizedCode = normalizeDiscountCode(code);
  const amount = typeof discountValue === 'number' || typeof discountValue === 'string' ? String(discountValue) : '';
  const expiry = readDiscountDate(expiresAt, 'expiry');
  const starts = readDiscountDate(startsAt, 'start');

  if ((id === null || code !== undefined) && !normalizedCode) {
    throw couponError('Enter a code using up to 48 letters, numbers, hyphens, or underscores.');
  }
  if (normalizedCode?.startsWith(SYSTEM_DISCOUNT_CODE_PREFIX)) throw couponError('This code prefix is reserved for built-in offers.');
  if (!['percent', 'fixed'].includes(discountType) || !/^\d{1,6}(?:\.\d{1,2})?$/.test(amount)
    || Number(amount) <= 0 || (discountType === 'percent' && Number(amount) > 100)) {
    throw couponError('Enter a positive discount with up to 2 decimal places. Percent discounts can be up to 100%.');
  }
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses <= 0 || maxUses > MAX_COMMERCE_INTEGER)) {
    throw couponError('Enter a positive whole usage limit or leave it blank.');
  }
  const fields = {
    ...audienceFields,
    discount_type: discountType, discount_value: amount, max_uses: maxUses, expires_at: expiry,
    ...(startsAt !== undefined && { starts_at: starts }),
    max_uses_per_user: 1,
  };
  const source = await getDiscountSource();
  try {
    return await source.transaction(async (manager) => {
      const coupons = manager.getRepository('promo_coupons');
      const reservations = manager.getRepository('discount_code_reservations');
      if (id === null) {
        if (starts && expiry && starts >= expiry) throw couponError('Expiry must be later than the start date.');
        if (selectedNumbers) await validateEligibleAccountNumbers(selectedNumbers);
        await reservations.insert({ code: normalizedCode });
        const result = await coupons.insert({ code: normalizedCode, ...fields, is_active: 0, is_draft: 1 });
        return { id: result.identifiers[0].id };
      }
      const where = { id, trashed_at: IsNull() };
      const existing = await coupons.findOne({ where, lock: { mode: 'pessimistic_write' } });
      if (!existing) throw couponError('Discount code not found.', 404);
      if (existing.system_key) throw couponError('Built-in offer settings are read-only.', 409);
      if (selectedNumbers) await validateEligibleAccountNumbers(selectedNumbers, existing.eligible_user_ids ?? []);
      const effectiveStart = startsAt === undefined ? existing.starts_at : starts;
      if (effectiveStart && expiry && effectiveStart >= expiry) throw couponError('Expiry must be later than the start date.');
      if (normalizedCode && normalizedCode !== existing.code) {
        await reservations.createQueryBuilder().insert().values({ code: existing.code }).orIgnore().updateEntity(false).execute();
        await reservations.insert({ code: normalizedCode });
        fields.code = normalizedCode;
      }
      await coupons.update(where, fields);
      return { id };
    });
  } catch (error) {
    if ((error.driverError?.code || error.code) === 'ER_DUP_ENTRY') {
      throw couponError('This discount code is already in use or has been retired.', 409);
    }
    throw error;
  }
}

export async function setAdminCouponActive(id, enabled) {
  if (typeof enabled !== 'boolean') throw couponError('Choose whether to activate or pause the discount.');
  const source = await getDiscountSource();
  return source.transaction(async (manager) => {
    const coupons = manager.getRepository('promo_coupons');
    const coupon = await coupons.findOne({ where: { id, trashed_at: IsNull() }, lock: { mode: 'pessimistic_write' } });
    if (!coupon) throw couponError('Discount code not found.', 404);
    if (enabled) {
      const status = discountStatus({ ...coupon, is_active: 1, is_draft: 0 });
      if (status === 'Expired') throw couponError('Change the expiry date before activating this code.', 409);
      if (status === 'Usage limit reached') throw couponError('This code has reached its total usage limit.', 409);
    }
    await coupons.update(id, { is_active: enabled ? 1 : 0, ...(enabled && { is_draft: 0 }) });
    return { id, enabled };
  });
}

export async function readPromotionDiscounts(ids) {
  if (ids?.length === 0) return [];
  const source = await getDiscountSource();
  return source.getRepository('promo_coupons').find({
    select: {
      id: true, code: true, discount_type: true, discount_value: true, system_key: true,
      is_active: true, is_draft: true, starts_at: true, expires_at: true, max_uses: true, used_count: true, audience: true,
    },
    where: { ...(ids && { id: In(ids) }), trashed_at: IsNull() },
    order: { code: 'ASC' },
  });
}

export function normalizeDiscountCode(code) {
  const normalized = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return /^[A-Z0-9][A-Z0-9_-]{0,47}$/.test(normalized) ? normalized : null;
}

export async function hasPriorPlanPurchase(userIds, audience, at, paymentId, billingManager) {
  const billing = billingManager ?? await getDataSource('billing');
  const history = billing.getRepository('payment_transactions').createQueryBuilder('payment')
    .innerJoin('subscription_plans', 'plan', 'plan.plan_code = payment.plan_code')
    .where('payment.user_id IN (:...userIds)', { userIds })
    .andWhere('UNIX_TIMESTAMP(payment.created_at) <= :at', { at: Math.floor(at.getTime() / 1000) })
    .andWhere('payment.status IN (:...statuses)', { statuses: audience === 'new_users' ? ['paid', 'refunded'] : ['paid'] });
  if (audience === 'returning_buyers') history.andWhere('payment.amount > 0');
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

export async function assertUnusedDiscount(coupon, scope, manager, options = {}) {
  if (await hasUsedDiscount(coupon, scope, manager, options)) {
    throw couponError(coupon.audience === 'new_users'
      ? 'This account has already used a new-user discount.'
      : 'This discount has already been used by this account.', 409);
  }
}

export async function assertDiscountAccountEligibility(coupon, account, manager, { at = new Date(), paymentId, scope, billingManager } = {}) {
  const audience = coupon.audience;
  if (!account || isPortalRestricted(account, 'student') || !Object.hasOwn(DISCOUNT_AUDIENCES, audience)) {
    throw couponError('This account is not eligible for the discount.', 403);
  }
  if (audience === 'selected_users' && !await selectedAudienceIncludes(coupon, account)) {
    throw couponError('This code is only available to selected accounts.', 403);
  }
  scope ??= await readDiscountAccountScope(account);
  if (audience === 'new_users') {
    const age = at.getTime() - await accountCreatedAt(account.id);
    if (!Number.isFinite(age) || !coupon.new_user_days || age < 0 || age >= coupon.new_user_days * 86_400_000 ||
        await hasPriorPlanPurchase(scope.userIds, audience, at, paymentId, billingManager)) {
      throw couponError('This code is only available to new accounts before their first plan purchase.', 403);
    }
  }
  if (audience === 'returning_buyers' && !await hasPriorPlanPurchase(scope.userIds, audience, at, paymentId, billingManager)) {
    throw couponError('This code requires a previous paid subscription plan.', 403);
  }
  await assertUnusedDiscount(coupon, scope, manager, { paymentId, billingManager });
}

export async function validatePromoCoupon(code, account, { countryCode, promotionId } = {}) {
  const normalized = normalizeDiscountCode(code);
  if (!normalized && (code != null || typeof promotionId !== 'string' || !promotionId || promotionId.length > 64)) {
    throw couponError('Enter a valid discount code.');
  }
  const control = await readDiscountPromotions();
  const linkedId = !normalized && control?.config?.promotions?.find(({ id }) => id === promotionId)?.discountId;
  if (!normalized && !linkedId) throw couponError('This discount code is unavailable.', 404);
  const source = await getDiscountSource();
  const coupon = await source.getRepository('promo_coupons').findOneBy({
    ...(normalized ? { code: normalized } : { id: linkedId }), trashed_at: IsNull(),
  });
  if (!coupon || coupon.system_key || discountStatus(coupon) !== 'Available') throw couponError('This discount code is unavailable.', 404);
  if (coupon.audience === 'selected_users' && !await selectedAudienceIncludes(coupon, account)) {
    throw couponError('This discount code is unavailable.', 404);
  }
  const promotion = findActiveDiscountPromotion(control, coupon.id, { countryCode, promotionId });
  if (!promotion) throw couponError('This discount code has no active promotion for this order.', 404);
  await assertDiscountAccountEligibility(coupon, account, source.manager);
  return { ...coupon, promotion };
}
