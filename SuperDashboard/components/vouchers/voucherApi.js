import { apiRequest } from '../../services/adminApiRequest';

const voucherPath = '/api/billing/admin/voucher-orders';

export function fetchExamVoucherOrders({ page, pageSize, trashed, signal }) {
  const params = new URLSearchParams({ page, pageSize, trashed });
  return apiRequest(`${voucherPath}?${params}`, { signal });
}

export function saveExamVoucherOrder(fields, id) {
  return apiRequest(id ? `${voucherPath}/${id}` : voucherPath, {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(fields),
  });
}

export function changeVoucherTrash(id, restoring) {
  return apiRequest(`${voucherPath}/${id}${restoring ? '/restore' : ''}`, { method: restoring ? 'POST' : 'DELETE' });
}
