import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

async function dashboardRequest(path, { signal, method = 'GET', body } = {}) {
  const token = getAuthToken();
  const timeout = AbortSignal.timeout(method === 'GET' ? 25_000 : 12_000);
  const response = await fetchWithServiceRetry(`/api/${path}`, {
    credentials: 'include', cache: 'no-store', method,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success || !payload.data) {
    throw Object.assign(new Error(payload?.message || 'Dashboard data could not be loaded.'), { status: response.status });
  }
  return payload.data;
}

export const readDashboardContent = (track, signal) => dashboardRequest(`ui-control/dashboard-content?${new URLSearchParams({ track })}`, { signal });
export const readActiveSidebarBanners = (track, signal) => dashboardRequest(`ui-control/sidebar-banners?${new URLSearchParams({ track })}`, { signal });
export const readDashboardPreferences = (track, signal) => dashboardRequest(`stats/home-preferences?${new URLSearchParams({ track })}`, { signal });
export const saveDashboardPreferences = (track, changes) => dashboardRequest('stats/home-preferences', { method: 'PATCH', body: { track, ...changes } });
export const readDashboardContentEditor = (signal) => dashboardRequest('ui-control/dashboard-content/editor', { signal });
export const saveDashboardContentEditor = (content) => dashboardRequest('ui-control/dashboard-content/editor', { method: 'PUT', body: content });
export const readDashboardSubscription = (signal) => dashboardRequest('billing/subscription', { signal });
export const readDashboardPayments = (signal) => dashboardRequest('billing/payment-history', { signal });
export const readDashboardReferrals = (signal) => dashboardRequest('promo/referrals/me', { signal });

export function getReferralSignupUrl(code) {
  return code ? `${window.location.origin}/signup?${new URLSearchParams({ ref: code })}` : '';
}
