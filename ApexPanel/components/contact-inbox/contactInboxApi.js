import { apiRequest } from '../../services/adminApiRequest';

const endpoint = '/api/contact-messages';

export function listInboxMessages(filters, signal) {
  return apiRequest(`${endpoint}?${new URLSearchParams(filters)}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) });
}

export function readInboxMessage(id, signal) {
  return apiRequest(`${endpoint}/${id}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) });
}

export function changeInboxMessage(id, action, fields) {
  const method = action === 'update' ? 'PATCH' : action === 'purge' ? 'DELETE' : 'POST';
  const path = method === 'POST' ? `${endpoint}/${id}/${action}` : `${endpoint}/${id}`;
  return apiRequest(path, { method, body: JSON.stringify(fields), signal: AbortSignal.timeout(20_000) });
}
