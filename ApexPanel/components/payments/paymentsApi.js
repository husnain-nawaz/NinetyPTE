import { apiRequest } from '../../services/adminApiRequest';
import { changeCommerceTrash } from '../commerce/commerceRecycleApi';

export function fetchAdminPayments({ signal, ...filters }) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null));
  return apiRequest('/api/billing/admin/payments?' + params, { signal });
}

export function fetchAdminPayment(id, { signal } = {}) {
  return apiRequest('/api/billing/admin/payments/' + encodeURIComponent(id), { signal });
}

export function changePaymentTrash(id, action) {
  return changeCommerceTrash('/api/billing/admin/payments', id, action);
}
