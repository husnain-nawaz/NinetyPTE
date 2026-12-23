import { apiRequest } from '../../services/adminApiRequest';

export function fetchExamVoucherOrders({ page, pageSize, signal }) {
  const params = new URLSearchParams({ page, pageSize });
  return apiRequest(`/api/billing/admin/voucher-orders?${params}`, { signal });
}

export function saveExamVoucherOrder(fields, id) {
  const path = '/api/billing/admin/voucher-orders';
  return apiRequest(id ? `${path}/${id}` : path, {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(fields),
  });
}
