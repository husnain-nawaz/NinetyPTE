// The PKR prices advertised on Pricing and Buy Subscription.
export const CHECKOUT_PRICES_PKR = Object.freeze({
  plan_10d: 2195,
  plan_30d: 4395,
  plan_60d: 6595,
  plan_90d: 8795,
  'mock-1': 695,
  'mock-3': 1695,
  'mock-5': 2495,
});

export const MOCK_PACK_SIZES = Object.freeze({ 'mock-1': 1, 'mock-3': 3, 'mock-5': 5 });

export function checkoutAmounts(price, discountType, discountValue) {
  const subtotal = Math.round(price * 100);
  const value = Math.round(Number(discountValue || 0) * 100);
  const savings = discountType === 'percent' ? Math.round(subtotal * value / 10_000) : value;
  const saved = Math.min(subtotal, savings);
  return { subtotal: (subtotal / 100).toFixed(2), amountSaved: (saved / 100).toFixed(2), amount: ((subtotal - saved) / 100).toFixed(2) };
}
