import { apiRequest } from '../../services/adminApiRequest';

const discountPath = '/api/promo/admin/coupons';

export function fetchDiscountCodes({ page, pageSize, trashed, signal }) {
  const params = new URLSearchParams({ page, pageSize, trashed });
  return apiRequest(`${discountPath}?${params}`, { signal });
}

export function saveDiscountCode(fields, id) {
  return apiRequest(id ? `${discountPath}/${id}` : discountPath, {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(fields),
  });
}

export function changeDiscountTrash(id, restoring) {
  return apiRequest(`${discountPath}/${id}${restoring ? '/restore' : ''}`, { method: restoring ? 'POST' : 'DELETE' });
}

export function fetchPromotionDiscounts({ signal } = {}) {
  return apiRequest('/api/promo/promotion-discounts', { signal });
}
