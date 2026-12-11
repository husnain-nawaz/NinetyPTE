import { hasDashboardPermission } from '../../../shared/dashboardPermissions.js';
import { sendError } from '../../shared/apiResponse.js';
import { withDashboardPermissions } from '../roles/roles.model.js';
import { findUserById } from './auth.model.js';
import { AUTH_COOKIE_NAME, verifyAuthToken } from './auth.service.js';

function parseCookies(cookieHeader) {
  const result = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  cookieHeader.split(';').forEach((part) => {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) return;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        // Ignore malformed cookie values.
      }
    }
  });
  return result;
}

export function extractTokenFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[AUTH_COOKIE_NAME] || null;
}

/**
 * Attaches `req.user` when a valid token is present without rejecting anonymous callers.
 */
export async function optionalAuth(req, _res, next) {
  try {
    const token = extractTokenFromRequest(req);
    const claims = verifyAuthToken(token);
    if (claims?.sub) {
      req.user = await findUserById(claims.sub);
    }
  } catch {
    req.user = null;
  }
  next();
}

/**
 * Enforces an authenticated MySQL user session on protected backend API routes.
 */
export async function requireAuth(req, res, next) {
  try {
    const token = extractTokenFromRequest(req);
    const claims = verifyAuthToken(token);
    if (!claims?.sub) {
      return sendError(res, 'Authentication required', 401);
    }
    const user = await findUserById(claims.sub);
    if (!user) {
      return sendError(res, 'User session is no longer valid', 401);
    }
    req.user = user;
    return next();
  } catch {
    return sendError(res, 'Authentication failed.', 401);
  }
}

/**
 * Restricts access strictly to authenticated Super Admin accounts.
 */
export async function requireSuperAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user?.role !== 'superadmin') {
      return sendError(res, 'Super Admin access required', 403);
    }
    return next();
  });
}
export function requireDashboardPermission(...permissions) {
  return (req, res, next) => requireAuth(req, res, () => {
    withDashboardPermissions(req.user).then((user) => {
      if (!permissions.some((permission) => hasDashboardPermission(user, permission))) {
        return sendError(res, 'You do not have permission for this dashboard feature.', 403);
      }
      req.user = user;
      return next();
    }).catch(next);
  });
}
