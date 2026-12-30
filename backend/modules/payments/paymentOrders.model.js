import { randomUUID } from 'node:crypto';
import { IsNull } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { checkoutAmounts } from '../../shared/subscriptionCheckout.js';
import { checkoutPrice } from '../../shared/checkoutProducts.js';
import { PEARSON_VOUCHER_PRODUCTS } from '../vouchers/voucherTypes.js';
import { couponError, getDiscountSource, normalizeDiscountCode, validatePromoCoupon } from '../discounts/discounts.model.js';
import { discountStatus } from '../discounts/discountStatus.js';
import { readSystemDiscountOffer } from '../discounts/systemDiscountOffers.model.js';

export async function createPaymentOrder(account, payload, { countryCode } = {}) {
  const planCode = payload.planCode ?? 'plan_30d';
  const checkoutKey = payload.checkoutKey ?? randomUUID();
  const code = payload.discountCode == null ? null : normalizeDiscountCode(payload.discountCode);
  const offerId = readCommerceRecordId(payload.offerId);
  const promotionId = payload.promotionId ?? null;
  const price = typeof planCode === 'string' ? checkoutPrice(planCode) : null;
  if (price === null) throw couponError('Choose a valid checkout plan.');
  if (Object.hasOwn(PEARSON_VOUCHER_PRODUCTS, planCode) && (payload.discountCode != null || payload.offerId != null)) {
    throw couponError('Pearson voucher pricing already includes the exam savings.');
  }
  if (payload.currency != null && payload.currency !== 'PKR') throw couponError('This checkout uses PKR.');
  if (payload.discountCode != null && !code) throw couponError('Enter a valid discount code.');
  if (payload.offerId != null && (!offerId || code)) throw couponError('Choose one offer or discount code for this order.');
  if (promotionId !== null && (typeof promotionId !== 'string' || !promotionId || promotionId.length > 64 || (!offerId && !code))) {
    throw couponError('Choose a valid promotion for this discount.');
  }
  if (typeof checkoutKey !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(checkoutKey)) {
    throw couponError('Invalid checkout reference.');
  }
  const source = await getDataSource('billing');
  const payments = source.getRepository('payment_transactions');
  const lookup = { checkout_key: checkoutKey, user_id: account.id, trashed_at: IsNull() };
  function orderResponse(row) {
    const promotion = parseJsonColumn(row?.metadata_json)?.checkoutDiscount?.promotion;
    if (!row || row.plan_code !== planCode || row.discount_offer_id !== offerId || (!offerId && row.discount_code !== code) ||
      (promotionId && promotion?.id !== promotionId)) {
      throw couponError('Start a new checkout for this selection.', 409);
    }
    return { transactionId: row.id, status: row.status, amount: row.amount, amountSaved: row.discount_saved ?? '0.00', currency: row.currency, discountCode: offerId ? null : row.discount_code, offerId };
  }
  const existing = await payments.findOneBy(lookup);
  if (existing) return orderResponse(existing);
  if (planCode.startsWith('plan_') && !await source.getRepository('subscription_plans').existsBy({ plan_code: planCode, is_active: 1 })) {
    throw couponError('This subscription plan is unavailable.', 409);
  }

  const selection = { countryCode, promotionId };
  const offer = offerId ? await readSystemDiscountOffer(account, offerId, { ...selection, planCode }) : null;
  const coupon = offer?.coupon ?? (code ? await validatePromoCoupon(code, account, selection) : null);
  const promotion = offer?.promotion ?? coupon?.promotion;
  const { amount, amountSaved } = checkoutAmounts(price, coupon?.discount_type, coupon?.discount_value);
  if (payload.quotedAmount != null && payload.quotedAmount !== amount) {
    throw couponError('The price has changed. Reopen checkout to review the current total.', 409);
  }
  const row = {
    user_id: account.id, plan_code: planCode, provider: 'local', currency: 'PKR', status: 'pending', amount,
    checkout_key: checkoutKey, discount_coupon_id: coupon?.id ?? null, discount_code: coupon?.code ?? null,
    discount_saved: coupon ? amountSaved : null, discount_offer_id: offerId,
    ...(promotion && { metadata_json: serializeJsonParam({ checkoutDiscount: {
      type: coupon.discount_type, value: coupon.discount_value, audience: coupon.audience,
      totalLimit: coupon.max_uses, perUserLimit: 1,
      promotion: { id: promotion.id, name: promotion.name, placement: promotion.placement },
    } }) }),
  };
  async function insertOrder() {
    const result = await payments.insert(row);
    return orderResponse({ ...row, id: result.identifiers[0].id });
  }
  try {
    if (!coupon) return await insertOrder();
    const discounts = await getDiscountSource();
    return await discounts.transaction(async (manager) => {
      const current = await manager.getRepository('promo_coupons').findOne({
        where: { id: coupon.id, trashed_at: IsNull() }, lock: { mode: 'pessimistic_read' },
      });
      if (!current || discountStatus(current) !== 'Available' ||
          ['code', 'discount_type', 'discount_value', 'audience', 'new_user_days'].some(key => current[key] !== coupon[key]) ||
          JSON.stringify(current.eligible_user_ids) !== JSON.stringify(coupon.eligible_user_ids)) {
        throw couponError('This discount was updated. Check the current offer before creating your order.', 409);
      }
      return insertOrder();
    });
  } catch (error) {
    if ((error.driverError?.code || error.code) !== 'ER_DUP_ENTRY') throw error;
    return orderResponse(await payments.findOneBy(lookup));
  }
}
