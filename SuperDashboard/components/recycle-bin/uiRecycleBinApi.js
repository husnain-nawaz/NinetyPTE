import { apiRequest } from '../../services/adminApiRequest';

function uiRecycleCollection(controlKey, collection) {
  const url = `/api/ui-control/${controlKey}/recycle-bin/${collection}`;
  return {
    read: ({ signal }) => apiRequest(url, { signal }),
    restore: (id) => apiRequest(`${url}/${encodeURIComponent(id)}/restore`, { method: 'POST' }),
    purge: (id) => apiRequest(`${url}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  };
}

export const promotionsRecycleBin = uiRecycleCollection('site_promotions', 'promotions');
export const customThemesRecycleBin = uiRecycleCollection('site_theme', 'customThemes');
export const eventSchedulesRecycleBin = uiRecycleCollection('site_theme', 'eventSchedules');
