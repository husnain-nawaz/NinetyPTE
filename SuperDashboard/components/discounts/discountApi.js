import { apiRequest } from '../../services/adminApiRequest';

export function fetchDiscountCodes({ page, pageSize, signal }) {
  const params = new URLSearchParams({ page, pageSize });
  return apiRequest(`/api/promo/admin/coupons?${params}`, { signal });
}

export function saveDiscountCode(fields, id) {
  const path = '/api/promo/admin/coupons';
  return apiRequest(id ? `${path}/${id}` : path, {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(fields),
  });
}

export function fetchPromotionDiscounts({ signal } = {}) {
  return apiRequest('/api/promo/promotion-discounts', { signal });
}
