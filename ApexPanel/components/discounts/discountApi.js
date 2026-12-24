import { apiRequest } from '../../services/adminApiRequest';
import { changeCommerceTrash } from '../commerce/commerceRecycleApi';

const discountPath = '/api/promo/admin/coupons';

export function fetchDiscountWorkspace(resource, signal) {
  return apiRequest(`/api/promo/admin/${resource}`, { signal });
}

export function saveDiscountCode(fields, id) {
  return apiRequest(id ? `${discountPath}/${id}` : discountPath, {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(fields),
  });
}

export function setDiscountEnabled(id, enabled) {
  return apiRequest(`${discountPath}/${id}/status`, { method: 'PATCH', body: JSON.stringify({ enabled }) });
}

export function changeDiscountTrash(id, action) {
  return changeCommerceTrash(discountPath, id, action);
}

export function recordDiscountRedemption(id, body) {
  return apiRequest(`${discountPath}/${id}/redemptions`, { method: 'POST', body: JSON.stringify(body) });
}

export function voidDiscountRedemption(id, reason) {
  return apiRequest(`/api/promo/admin/redemptions/${id}/void`, { method: 'PATCH', body: JSON.stringify({ reason }) });
}

export function fetchPromotionDiscounts({ signal } = {}) {
  return apiRequest('/api/promo/promotion-discounts', { signal });
}
