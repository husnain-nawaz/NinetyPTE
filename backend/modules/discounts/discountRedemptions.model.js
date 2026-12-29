import { In, IsNull } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { CHECKOUT_PRICES_PKR } from '../../shared/subscriptionCheckout.js';
import { accountKeyFromNumber } from '../../shared/accountNumber.js';
import { SYSTEM_DISCOUNTS } from '../../shared/systemDiscounts.js';
import { findUserById } from '../auth/auth.model.js';
import { findAccountIdsByNumber, findActiveAccountIdByNumber, loadAccountNumbers } from '../auth/accountNumbers.model.js';
import { User } from '../auth/user.entity.js';
import { getPremiumBillingSource } from '../billing/premiumAccess.model.js';
import { findUiControlByKey, listUiRecycleItems } from '../ui-control/uiControl.model.js';
import { assertDiscountAccountEligibility, assertUnusedDiscount, couponError, getDiscountSource, hasPriorPlanPurchase, readDiscountDate, resolveEligibleAccountNumbers } from './discounts.model.js';
import { lockDiscountAccount, readDiscountAccountScope } from './discountUsage.model.js';

const statusSql = `CASE
  WHEN coupon.trashed_at IS NOT NULL THEN 'archived'
  WHEN coupon.is_draft = 1 THEN 'draft'
  WHEN coupon.is_active <> 1 THEN 'paused'
  WHEN coupon.expires_at <= :now THEN 'expired'
  WHEN coupon.starts_at > :now THEN 'scheduled'
  WHEN coupon.used_count >= coupon.max_uses THEN 'limit'
  ELSE 'available' END`;
const codeStatuses = new Set(['available', 'draft', 'paused', 'expired', 'scheduled', 'limit']);
const sources = new Set(['paid_payment', 'external']);
const unvoided = 'redemption.voided_at IS NULL';
const safeText = (value, length) => typeof value === 'string' ? value.trim().slice(0, length) : '';
const metrics = (row = {}) => ({
  uses: Number(row.uses || 0),
  users: Number(row.users || 0),
  promotionUses: Number(row.promotionUses || 0),
});

function pageWindow(total, query) {
  const pageSize = Math.min(Math.max(Math.trunc(Number(query.pageSize)) || 20, 1), 50);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(Math.trunc(Number(query.page)) || 1, 1), totalPages);
  return { total, page, pageSize, totalPages };
}

async function promotionCatalog() {
  const [control, archived] = await Promise.all([
    findUiControlByKey('site_promotions'),
    listUiRecycleItems('site_promotions', 'promotions'),
  ]);
  return [...(control?.config?.promotions || []), ...archived];
}

function ledgerMetrics(qb) {
  return qb.select('COUNT(*)', 'uses')
    .addSelect('COUNT(DISTINCT redemption.user_id)', 'users')
    .addSelect('COUNT(redemption.promotion_id)', 'promotionUses');
}

export async function listDiscountCodes(query) {
  const source = await getDiscountSource();
  const system = query.kind === 'system';
  const couponQuery = source.getRepository('promo_coupons').createQueryBuilder('coupon');
  const scope = couponQuery.clone().where(query.trashed === 'true' ? 'coupon.trashed_at IS NOT NULL' : 'coupon.trashed_at IS NULL')
    .setParameter('now', new Date());
  if (query.kind === 'custom') scope.andWhere('coupon.system_key IS NULL');
  if (system) scope.andWhere('coupon.system_key IN (:...systemKeys)', { systemKeys: Object.keys(SYSTEM_DISCOUNTS) });
  const list = scope.clone();
  if (codeStatuses.has(query.status)) list.andWhere(`(${statusSql}) = :status`, { status: query.status });
  const search = safeText(query.search, 48);
  if (search) {
    const matchingKeys = Object.entries(SYSTEM_DISCOUNTS).filter(([, offer]) => offer.name.toLowerCase().includes(search.toLowerCase())).map(([key]) => key);
    list.andWhere(matchingKeys.length
      ? '(LOCATE(UPPER(:search), UPPER(coupon.code)) > 0 OR coupon.system_key IN (:...matchingKeys))'
      : 'LOCATE(UPPER(:search), UPPER(coupon.code)) > 0', { search, matchingKeys });
  }
  const ledger = source.getRepository('discount_redemptions').createQueryBuilder('redemption').where(unvoided);
  if (system) {
    ledger.innerJoin('promo_coupons', 'ledgerCoupon', 'ledgerCoupon.id = redemption.coupon_id AND ledgerCoupon.system_key IN (:...systemKeys)', {
      systemKeys: Object.keys(SYSTEM_DISCOUNTS),
    });
  } else if (query.kind === 'custom') {
    ledger.leftJoin('promo_coupons', 'ledgerCoupon', 'ledgerCoupon.id = redemption.coupon_id')
      .andWhere('ledgerCoupon.system_key IS NULL');
  }
  const [total, overview, tracked, catalog] = await Promise.all([
    list.getCount(),
    scope.clone().select('COUNT(*)', 'codes')
      .addSelect(`SUM((${statusSql}) = 'available')`, 'available')
      .addSelect('SUM(coupon.used_count)', 'lifetimeUses').getRawOne(),
    ledgerMetrics(ledger.clone()).getRawOne(),
    system ? [] : promotionCatalog().catch(() => null),
  ]);
  const pagination = pageWindow(total, query);
  const items = total ? await list.orderBy('coupon.id', 'DESC').skip((pagination.page - 1) * pagination.pageSize)
    .take(pagination.pageSize).getMany() : [];
  return {
    ...pagination,
    items: items.map((coupon) => ({
      ...coupon,
      linkedPromotions: catalog?.filter((promo) => Number(promo.discountId) === coupon.id && !promo.deletedAt).length ?? null,
    })),
    summary: { codes: Number(overview.codes), available: Number(overview.available || 0), lifetimeUses: Number(overview.lifetimeUses || 0), ...metrics(tracked) },
  };
}

export async function getDiscountDetails(id) {
  const source = await getDiscountSource();
  const coupon = await source.getRepository('promo_coupons').findOneBy({ id });
  if (!coupon) return null;
  const ledger = source.getRepository('discount_redemptions').createQueryBuilder('redemption')
    .where('redemption.coupon_id = :id', { id }).andWhere(unvoided);
  const [summary, totals, catalog, delivery] = await Promise.all([
    ledgerMetrics(ledger.clone()).getRawOne(),
    ledger.clone().andWhere('redemption.promotion_id IS NOT NULL')
      .select('redemption.promotion_id', 'id').addSelect('MAX(redemption.promotion_name)', 'name')
      .addSelect('MAX(redemption.promotion_placement)', 'placement')
      .addSelect('COUNT(*)', 'uses').addSelect('COUNT(DISTINCT redemption.user_id)', 'users')
      .groupBy('redemption.promotion_id').orderBy('uses', 'DESC').getRawMany(),
    promotionCatalog().catch(() => null),
    coupon.system_key ? source.getRepository('system_discount_offers').createQueryBuilder('offer')
      .select('COUNT(DISTINCT CASE WHEN offer.impressions > 0 THEN offer.user_id END)', 'users').addSelect('SUM(offer.impressions)', 'impressions')
      .addSelect('COUNT(DISTINCT CASE WHEN offer.dismissed_at IS NOT NULL THEN offer.user_id END)', 'dismissed')
      .where('offer.coupon_id = :id', { id }).getRawOne() : null,
  ]);
  const linked = catalog?.filter((promo) => Number(promo.discountId) === id) ?? [];
  const promotions = new Map(totals.map((row) => [row.id, { ...row, uses: Number(row.uses), users: Number(row.users), linked: false }]));
  for (const promo of linked) {
    promotions.set(promo.id, {
      uses: 0, users: 0, ...promotions.get(promo.id), id: promo.id, name: promo.name, placement: promo.placement,
      linked: true, archived: Boolean(promo.deletedAt), enabled: Boolean(promo.enabled),
    });
  }
  const eligibleAccountNumbers = await resolveEligibleAccountNumbers(coupon.eligible_user_ids ?? []);
  return { coupon: { ...coupon, eligibleAccountNumbers }, summary: metrics(summary), promotions: [...promotions.values()], promotionsUnavailable: !catalog,
    delivery: delivery && { users: Number(delivery.users), impressions: Number(delivery.impressions || 0), dismissed: Number(delivery.dismissed) } };
}

export async function listDiscountRedemptions(query, { includeUsers, includeDeleted }) {
  const source = await getDiscountSource();
  const list = source.getRepository('discount_redemptions').createQueryBuilder('redemption');
  const couponId = readCommerceRecordId(query.coupon);
  const userId = readCommerceRecordId(query.user);
  if ((query.coupon && !couponId) || (query.user && !userId)) throw couponError('Invalid coupon or user ID.');
  if (couponId) list.andWhere('redemption.coupon_id = :couponId', { couponId });
  if (userId) list.andWhere('redemption.user_id = :userId', { userId });
  if (query.status === 'confirmed') list.andWhere(unvoided);
  if (query.status === 'voided') list.andWhere('redemption.voided_at IS NOT NULL');
  if (sources.has(query.source)) list.andWhere('redemption.source_type = :source', { source: query.source });
  if (query.attribution === 'promo') list.andWhere('redemption.promotion_id IS NOT NULL');
  if (query.attribution === 'offer') list.andWhere('redemption.offer_id IS NOT NULL');
  if (query.attribution === 'direct') list.andWhere('redemption.promotion_id IS NULL AND redemption.offer_id IS NULL');
  if (query.promotion && typeof query.promotion === 'string') list.andWhere('redemption.promotion_id = :promotion', { promotion: query.promotion });
  const from = query.dateFrom ? readDiscountDate(`${query.dateFrom}T00:00:00.000Z`, 'start') : null;
  const through = query.dateThrough ? readDiscountDate(`${query.dateThrough}T00:00:00.000Z`, 'end') : null;
  if (from && through && from > through) throw couponError('The end date must be on or after the start date.');
  if (from) list.andWhere('redemption.redeemed_at >= :from', { from });
  if (through) list.andWhere('redemption.redeemed_at <= :until', { until: new Date(through.getTime() + 86_400_000 - 1) });
  const search = safeText(query.search, 120);
  if (search) {
    const id = readCommerceRecordId(search.replace(/^#/, ''));
    const accountIds = await findAccountIdsByNumber(search);
    if (accountKeyFromNumber(search)) list.andWhere(accountIds.length ? 'redemption.user_id IN (:...accountIds)' : '1 = 0', { accountIds });
    else list.andWhere(`(LOCATE(LOWER(:search), LOWER(redemption.coupon_code)) > 0
      OR LOCATE(LOWER(:search), LOWER(redemption.reference)) > 0
      OR LOCATE(LOWER(:search), LOWER(redemption.promotion_name)) > 0
      OR redemption.id = :id OR redemption.user_id = :id OR redemption.payment_id = :id)`, { search, id });
  }
  const window = pageWindow(await list.getCount(), query);
  const items = window.total ? await list.orderBy('redemption.redeemed_at', 'DESC').addOrderBy('redemption.id', 'DESC')
    .skip((window.page - 1) * window.pageSize).take(window.pageSize).getMany() : [];
  const userIds = [...new Set(items.map(({ user_id }) => user_id))];
  const [accounts, numbers] = await Promise.all([
    includeUsers && userIds.length ? (await getDataSource('auth')).getRepository(User).find({
      select: { id: true, name: true, email: true, deletedAt: true },
      where: { id: In(userIds), ...(!includeDeleted && { deletedAt: IsNull() }) },
    }) : [],
    loadAccountNumbers(userIds),
  ]);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  return { ...window, items: items.map(({ active_reference: _activeReference, welcome_user_id: _welcomeUser, ...row }) => ({
    ...row, accountNumber: numbers.get(Number(row.user_id)) ?? null, account: accountById.get(row.user_id) ?? null,
  })) };
}

async function redemptionEvidence(input, sourceType) {
  const userId = input.accountNumber === undefined ? readCommerceRecordId(input.userId) : await findActiveAccountIdByNumber(input.accountNumber);
  if (!userId) throw couponError('Enter the active account number for this redemption.');
  const account = await findUserById(userId);
  if (!account) throw couponError('Current user account not found.', 404);
  const external = sourceType === 'external';
  const reference = typeof input.reference === 'string' ? input.reference.trim() : '';
  if (external && (!reference || reference.length > 120 || /\p{Cc}/u.test(reference))) {
    throw couponError('Enter an external receipt or order reference of up to 120 characters.');
  }
  if (external && !input.orderId) {
    return { account, reference, activeReference: `external:${reference}`, paymentId: null };
  }
  const paymentId = readCommerceRecordId(external ? input.orderId : input.paymentId);
  if (!paymentId) throw couponError(external ? 'Enter a checkout order ID.' : 'Enter a paid transaction ID.');
  const billing = await getDataSource('billing');
  const payment = await billing.getRepository('payment_transactions').createQueryBuilder('payment')
    .select(['id', 'user_id', 'plan_code', 'status', 'currency', 'checkout_key', 'discount_coupon_id', 'discount_code', 'discount_saved', 'discount_offer_id', 'trashed_at', 'metadata_json'])
    .addSelect('UNIX_TIMESTAMP(payment.created_at)', 'purchase_epoch')
    .where('payment.id = :paymentId', { paymentId }).getRawOne();
  if (!payment) throw couponError('Payment transaction not found.', 404);
  if (payment.user_id !== userId) throw couponError('The transaction belongs to a different user.', 409);
  if (external) {
    if (!payment.discount_offer_id || payment.trashed_at || !['paid', 'pending'].includes(payment.status)) throw couponError('Choose a valid checkout order for this built-in offer.', 409);
  } else if (payment.status !== 'paid') throw couponError('Only a paid transaction can confirm a redemption.', 409);
  const order = payment.checkout_key ? {
    couponId: payment.discount_coupon_id, code: payment.discount_code, amountSaved: payment.discount_saved,
    offerId: payment.discount_offer_id, planCode: payment.plan_code,
    discountSnapshot: parseJsonColumn(payment.metadata_json)?.checkoutDiscount,
  } : null;
  return {
    account, reference: external ? reference : String(paymentId), activeReference: external ? `external:${reference}` : `payment:${paymentId}`, paymentId,
    currency: payment.currency, purchasedAt: new Date(Number(payment.purchase_epoch) * 1000), order,
  };
}

export async function recordDiscountRedemption(couponId, actorId, input) {
  const sourceType = input.source;
  if (!sources.has(sourceType)) throw couponError('Choose a paid transaction or external receipt.');
  const now = new Date();
  const evidence = await redemptionEvidence(input, sourceType);
  const requestedDate = readDiscountDate(input.redeemedAt, 'redemption');
  const redeemedAt = evidence.order ? now : requestedDate ?? evidence.purchasedAt ?? now;
  if (redeemedAt > now) throw couponError('A confirmed redemption cannot be dated in the future.');
  if (evidence.order && evidence.order.couponId !== couponId) {
    throw couponError('The order did not use this discount code.', 409);
  }
  const amount = evidence.order ? evidence.order.amountSaved
    : input.amountSaved == null || input.amountSaved === '' ? null : String(input.amountSaved);
  const currency = amount == null ? null : safeText(evidence.currency ?? input.currency, 12).toUpperCase();
  if (amount != null && (!/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || !/^[A-Z]{3}$/.test(currency))) {
    throw couponError('Enter a positive savings amount with up to two decimal places and a three-letter currency.');
  }
  const discountSnapshot = evidence.order?.discountSnapshot;
  const appliedAt = evidence.purchasedAt ?? redeemedAt;
  let promotion = discountSnapshot?.promotion ?? null;
  if (promotion && input.promotionId && input.promotionId !== promotion.id) {
    throw couponError('Use the promotion recorded on this checkout order.', 409);
  }
  if (!promotion && input.promotionId) {
    promotion = (await promotionCatalog()).find((promo) => promo.id === input.promotionId &&
      Number(promo.discountId) === couponId && (!promo.startsAt || new Date(promo.startsAt) <= appliedAt) &&
      (!promo.endsAt || new Date(promo.endsAt) >= appliedAt) && (!promo.deletedAt || new Date(promo.deletedAt) >= appliedAt));
  }
  if (!promotion && (input.promotionId || (sourceType === 'external' && !evidence.order))) {
    throw couponError('Choose a linked promotion whose schedule covers the recorded use.', 409);
  }

  const source = await getDiscountSource();
  const billing = await getPremiumBillingSource();
  const scope = await readDiscountAccountScope(evidence.account);
  try {
    return await billing.transaction('READ COMMITTED', async (billingManager) => {
      await lockDiscountAccount(billingManager, scope.accountKey);
      const payment = evidence.paymentId && await billingManager.getRepository('payment_transactions').findOneBy({ id: evidence.paymentId });
      return source.transaction(async (manager) => {
        const coupons = manager.getRepository('promo_coupons');
        const ledger = manager.getRepository('discount_redemptions');
        const coupon = await coupons.findOne({ where: { id: couponId, trashed_at: IsNull() }, lock: { mode: 'pessimistic_write' } });
        if (!coupon) throw couponError('Current discount code not found.', 404);
        if (evidence.paymentId && await ledger.existsBy({ payment_id: evidence.paymentId, voided_at: IsNull() })) {
          throw couponError('This payment already has a confirmed redemption.', 409);
        }
        const audience = discountSnapshot?.audience ?? coupon.audience;
        const welcome = audience === 'new_users';
        const accountId = evidence.account.id;
        const offerId = evidence.order?.offerId;
        const usage = { at: appliedAt, paymentId: evidence.paymentId, scope, billingManager };
        if (coupon.system_key && !offerId) throw couponError('Choose the checkout order that received this built-in offer.', 409);
        if (!evidence.order) {
          if (Number(coupon.is_draft) === 1) throw couponError('Activate this draft before recording any uses.', 409);
          if ((coupon.starts_at && coupon.starts_at > appliedAt) || (coupon.expires_at && coupon.expires_at <= appliedAt)) {
            throw couponError('The recorded use is outside this discount’s validity period.', 409);
          }
          if (coupon.max_uses != null && coupon.used_count >= coupon.max_uses) throw couponError('This discount has reached its total usage limit.', 409);
          await assertDiscountAccountEligibility(coupon, evidence.account, manager, usage);
        } else if (payment?.status !== 'paid') {
          if (payment?.status !== 'pending' || payment.trashed_at) throw couponError('Choose a valid checkout order.', 409);
          await assertUnusedDiscount({ id: couponId, audience }, scope, manager, usage);
          if (welcome && await hasPriorPlanPurchase(scope.userIds, audience, now, evidence.paymentId, billingManager)) {
            throw couponError('The welcome discount applies to the first completed plan purchase.', 409);
          }
        }
        const historicalPrice = coupon.system_key && CHECKOUT_PRICES_PKR[evidence.order?.planCode];
        const discountValue = discountSnapshot?.value ?? (historicalPrice
          ? (Number(amount) * 100 / historicalPrice).toFixed(2) : coupon.discount_value);
        const created = await ledger.insert({
          coupon_id: couponId, coupon_code: evidence.order?.code ?? coupon.code, user_id: accountId,
          source_type: sourceType, payment_id: evidence.paymentId, reference: evidence.reference, active_reference: evidence.activeReference,
          promotion_id: promotion?.id ?? null, promotion_name: promotion?.name ?? null, promotion_placement: promotion?.placement ?? null,
          amount_saved: amount, currency, discount_type: discountSnapshot?.type ?? coupon.discount_type, discount_value: discountValue,
          total_limit: discountSnapshot && Object.hasOwn(discountSnapshot, 'totalLimit') ? discountSnapshot.totalLimit : coupon.max_uses,
          per_user_limit: discountSnapshot?.perUserLimit ?? 1, redeemed_at: redeemedAt, recorded_by: actorId,
          audience, welcome_user_id: welcome ? accountId : null, offer_id: offerId ?? null,
        });
        await coupons.increment({ id: couponId }, 'used_count', 1);
        return { id: created.identifiers[0].id, couponId, userId: accountId, promotionId: promotion?.id ?? null, offerId: offerId ?? null };
      });
    });
  } catch (error) {
    if ((error.driverError?.code || error.code) === 'ER_DUP_ENTRY') {
      if (await source.getRepository('discount_redemptions').existsBy({ active_reference: evidence.activeReference })) {
        throw couponError('This payment or receipt already has a confirmed redemption.', 409);
      }
      throw couponError('This account has already used a new-user discount.', 409);
    }
    throw error;
  }
}

export async function voidDiscountRedemption(id, actorId, rawReason) {
  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (!reason || reason.length > 300) throw couponError('Enter a reason of up to 300 characters.');
  const source = await getDiscountSource();
  const previous = await source.getRepository('discount_redemptions').findOneBy({ id });
  if (!previous) throw couponError('Redemption not found.', 404);
  return source.transaction(async (manager) => {
    const coupons = manager.getRepository('promo_coupons');
    const ledger = manager.getRepository('discount_redemptions');
    const coupon = await coupons.findOne({ where: { id: previous.coupon_id }, lock: { mode: 'pessimistic_write' } });
    const result = await ledger.update({ id, voided_at: IsNull() }, {
      active_reference: null, welcome_user_id: null, voided_at: new Date(), voided_by: actorId, void_reason: reason,
    });
    if (!result.affected) throw couponError('This redemption was already voided.', 409);
    if (coupon?.used_count > 0) await coupons.decrement({ id: coupon.id }, 'used_count', 1);
    return { id, couponId: previous.coupon_id, userId: previous.user_id, reason };
  });
}
