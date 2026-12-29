const checkoutPaths = new Set(['/pricing', '/v1/buy-subscription', '/v1/core/buy-subscription']);

export function promotionCheckoutUrl(destination, promotion) {
  if (!destination?.startsWith('/') || destination.startsWith('//') || !promotion?.discount) return destination;
  const url = new URL(destination, window.location.origin);
  if (!checkoutPaths.has(url.pathname)) return destination;
  url.searchParams.set('promotion', promotion.id);
  if (promotion.discount.offerId) url.searchParams.set('offer', promotion.discount.offerId);
  else url.searchParams.delete('offer');
  return `${url.pathname}${url.search}${url.hash}`;
}
