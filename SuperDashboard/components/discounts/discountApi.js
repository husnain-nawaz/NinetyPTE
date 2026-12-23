import { apiRequest } from '../../services/adminApiRequest';
import { changeCommerceTrash } from '../commerce/commerceRecycleApi';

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

export function changeDiscountTrash(id, action) {
  return changeCommerceTrash(discountPath, id, action);
}

export function fetchPromotionDiscounts({ signal } = {}) {
  return apiRequest('/api/promo/promotion-discounts', { signal });
}
