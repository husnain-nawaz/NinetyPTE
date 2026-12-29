import { In, IsNull, Not } from 'typeorm';
import { accountKeyFromNumber, accountNumberFor } from '../../shared/accountNumber.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { findAccountIdsByNumber } from '../auth/accountNumbers.model.js';
import { getPremiumBillingSource } from '../billing/premiumAccess.model.js';

export async function readDiscountAccountScope(account) {
  const number = account.accountNumber ?? accountNumberFor(account);
  const accountKey = accountKeyFromNumber(number) ?? account.id;
  const history = await findAccountIdsByNumber(number);
  return { accountKey, userIds: [...new Set([account.id, ...history])] };
}

export async function lockDiscountAccount(billingManager, accountKey) {
  await billingManager.query('INSERT INTO billing_account_locks (user_id) VALUES (?) ON DUPLICATE KEY UPDATE user_id = user_id', [accountKey]);
}

export async function hasUsedDiscount(coupon, scope, promoManager, { billingManager, paymentId } = {}) {
  const welcome = coupon.audience === 'new_users';
  const { accountKey, userIds } = scope;
  const redemptions = promoManager.getRepository('discount_redemptions').createQueryBuilder('redemption')
    .where('redemption.user_id IN (:...userIds) AND redemption.voided_at IS NULL', { userIds })
    .andWhere(welcome ? '(redemption.coupon_id = :couponId OR redemption.welcome_user_id IS NOT NULL)' : 'redemption.coupon_id = :couponId', { couponId: coupon.id });
  if (paymentId) redemptions.andWhere('(redemption.payment_id IS NULL OR redemption.payment_id <> :paymentId)', { paymentId });
  if (await redemptions.getExists()) return true;

  billingManager ??= (await getPremiumBillingSource()).manager;
  const excluding = paymentId ? { payment_id: Not(paymentId) } : {};
  const confirmations = billingManager.getRepository('payment_confirmations');
  if (await confirmations.existsBy([
    { discount_account_key: accountKey, discount_coupon_id: coupon.id, ...excluding },
    ...(welcome ? [{ welcome_discount_account_key: accountKey, ...excluding }] : []),
  ])) return true;

  // Older checkouts stored the applied coupon on the paid transaction.
  const transactions = billingManager.getRepository('payment_transactions');
  const condition = { user_id: In(userIds), status: In(['paid', 'refunded']), ...(paymentId && { id: Not(paymentId) }) };
  if (!welcome) return transactions.existsBy({ ...condition, discount_coupon_id: coupon.id });
  const paid = await transactions.find({
    select: { discount_coupon_id: true, metadata_json: true },
    where: { ...condition, discount_coupon_id: Not(IsNull()) },
  });
  if (paid.some((row) => row.discount_coupon_id === coupon.id || parseJsonColumn(row.metadata_json)?.checkoutDiscount?.audience === 'new_users')) {
    return true;
  }
  const olderCouponIds = [...new Set(paid.filter((row) => !parseJsonColumn(row.metadata_json)?.checkoutDiscount?.audience)
    .map(({ discount_coupon_id }) => discount_coupon_id))];
  return olderCouponIds.length > 0 && promoManager.getRepository('promo_coupons')
    .existsBy({ id: In(olderCouponIds), audience: 'new_users' });
}
