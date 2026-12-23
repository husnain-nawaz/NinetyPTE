import { apiRequest } from '../../services/adminApiRequest';

export function changeCommerceTrash(path, id, action) {
  if (action === 'restore') return apiRequest(`${path}/${id}/restore`, { method: 'POST' });
  const recordPath = action === 'purge' ? `${path}/recycle-bin/${id}` : `${path}/${id}`;
  return apiRequest(recordPath, { method: 'DELETE' });
}
