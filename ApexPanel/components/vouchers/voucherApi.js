import { apiRequest } from '../../services/adminApiRequest';
import { changeCommerceTrash } from '../commerce/commerceRecycleApi';

const voucherPath = '/api/billing/admin/voucher-orders';
const stockPath = '/api/billing/admin/pearson-stock';
const mockPath = '/api/billing/admin/mock-vouchers';

function fetchRecords(path, { page = 1, pageSize = 20, trashed = false, search = '', status = '', available = false,
  examType = '', countryCode = '', signal }) {
  const params = new URLSearchParams({ page, pageSize, trashed, search, status, available, examType, countryCode });
  return apiRequest(`${path}?${params}`, { signal });
}

export const fetchExamVoucherOrders = (options) => fetchRecords(voucherPath, options);
export const fetchPearsonStock = (options) => fetchRecords(stockPath, options);
export const fetchMockVouchers = (options) => fetchRecords(mockPath, options);
export const fetchVoucherStudents = (search, signal) => apiRequest(`/api/billing/admin/voucher-students?${new URLSearchParams({ search })}`, { signal });

export const savePearsonStock = (fields) => apiRequest(stockPath, { method: 'POST', body: JSON.stringify(fields) });
export const grantMockVouchers = (fields) => apiRequest(`${mockPath}/grant`, { method: 'POST', body: JSON.stringify(fields) });
export const revokeMockVoucher = (id) => apiRequest(`${mockPath}/${id}/revoke`, { method: 'PATCH' });

export function saveExamVoucherOrder(fields, id) {
  return apiRequest(id ? `${voucherPath}/${id}` : voucherPath, {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(fields),
  });
}

export function changeVoucherTrash(id, action) {
  return changeCommerceTrash(voucherPath, id, action);
}
