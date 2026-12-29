import { isApexPanelPath } from './apexPanel.js';

function normalizePath(p) {
  const clean = String(p || '/').trim().toLowerCase();
  if (clean.length > 1 && clean.endsWith('/')) return clean.slice(0, -1);
  return clean || '/';
}

const PORTAL_DASHBOARD_PATHS = ['/dashboard', '/v1/dashboard', '/pte-dashboard', '/v1/core/dashboard', '/core-dashboard'];

export function isPortalHomePath(pathname) {
  return typeof pathname === 'string' && PORTAL_DASHBOARD_PATHS.includes(normalizePath(pathname));
}

const PORTAL_APP_PREFIXES = [
  '/dashboard', '/v1/', '/core-', '/analytics', '/question-weightage',
  '/exam-pattern', '/practice-history', '/section-practice-history',
  '/youtube-videos', '/vocab-bank', '/grammar', '/prediction',
  '/templates', '/profile', '/pte-dashboard',
];

export function matchesPromoRoute(promo, pathname) {
  if (!promo) return false;
  const path = normalizePath(pathname);
  if (isApexPanelPath(path)) {
    return false;
  }

  const scope = promo.targetScope || 'dashboard';
  if (scope === 'all') return true;
  if (scope === 'dashboard') {
    return PORTAL_DASHBOARD_PATHS.some((d) => path === d || path.startsWith(`${d}/`));
  }
  if (scope === 'practice') {
    return path.includes('/practice') || path.includes('/mock-test');
  }
  if (scope === 'landing') {
    const isAuth = /^\/(login|signin|signup|register|forgot-password)$/.test(path);
    const isPortal = PORTAL_APP_PREFIXES.some((prefix) => path.startsWith(prefix));
    return !isPortal && !isAuth;
  }

  const patterns = Array.isArray(promo.targetPaths) ? promo.targetPaths : [];
  if (!patterns.length) return false;
  return patterns.some((rawPattern) => {
    const pattern = normalizePath(rawPattern);
    if (pattern === '*') return true;
    if (pattern.endsWith('/*')) {
      const prefix = pattern.slice(0, -2);
      return path === prefix || path.startsWith(`${prefix}/`);
    }
    return path === pattern;
  });
}
