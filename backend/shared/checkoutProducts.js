import { CHECKOUT_PRICES_PKR, MOCK_PACK_SIZES } from './subscriptionCheckout.js';
import { PEARSON_PRACTICE_PLAN, PEARSON_VOUCHER_PRICE, PEARSON_VOUCHER_PRODUCTS } from '../modules/vouchers/voucherTypes.js';

export function checkoutPrice(planCode) {
  if (Object.hasOwn(PEARSON_VOUCHER_PRODUCTS, planCode)) return PEARSON_VOUCHER_PRICE;
  return Object.hasOwn(CHECKOUT_PRICES_PKR, planCode) ? CHECKOUT_PRICES_PKR[planCode] : null;
}

export function checkoutProductName(planCode) {
  if (Object.hasOwn(PEARSON_VOUCHER_PRODUCTS, planCode)) return `${PEARSON_VOUCHER_PRODUCTS[planCode]} exam voucher`;
  if (Object.hasOwn(MOCK_PACK_SIZES, planCode)) {
    const count = MOCK_PACK_SIZES[planCode];
    return `${count} Mock Test${count === 1 ? '' : 's'}`;
  }
  if (planCode === PEARSON_PRACTICE_PLAN) return 'Pearson Voucher Practice Access';
  return planCode;
}
