export const ACCOUNT_RESTRICTED_PATH = '/account-restricted';

export function isPortalRestricted(user, portal, now = Date.now()) {
  if (!user || user.role === 'superadmin') return false;
  const access = user.access?.[portal];
  if (!access?.restricted) return false;
  const end = access.until ? new Date(access.until).getTime() : NaN;
  return !Number.isFinite(end) || end > now;
}
