import { hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { isPortalRestricted } from '../../shared/accountAccess.js';
import { APEX_PANEL_NAME } from '../../shared/apexPanel.js';
import { SESSION_ENDED_HEADER } from '../../shared/authSession.js';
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

export function extractSessionCookie(req) {
  return parseCookies(req.headers.cookie)[AUTH_COOKIE_NAME] || null;
}

export function extractTokenFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return extractSessionCookie(req);
}

export async function getRequestSessionUser(req) {
  const claims = verifyAuthToken(extractTokenFromRequest(req));
  if (!claims) return null;
  const user = await findUserById(claims.sub);
  return user && user.sessionVersion === claims.sessionVersion ? user : null;
}

/**
 * Attaches `req.user` when a valid token is present without rejecting anonymous callers.
 */
export async function optionalAuth(req, _res, next) {
  try {
    req.user = await getRequestSessionUser(req);
  } catch {
    req.user = null;
  }
  next();
}

export async function readSessionUser(req, _res, next) {
  try {
    req.user = await getRequestSessionUser(req);
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Enforces an authenticated MySQL user session on protected backend API routes.
 */
export async function requireAuth(req, res, next) {
  try {
    const user = await getRequestSessionUser(req);
    if (!user) {
      res.set('Cache-Control', 'private, no-store');
      res.set(SESSION_ENDED_HEADER, '1');
      return sendError(res, 'User session is no longer valid', 401);
    }
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireStudentPortal(req, res, next) {
  return requireAuth(req, res, () => {
    if (isPortalRestricted(req.user, 'student')) {
      return sendError(res, 'Your Student Portal access is restricted.', 403);
    }
    return next();
  });
}

/**
 * Restricts access strictly to authenticated Super Admin accounts.
 */
export async function requireSuperAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user?.role !== 'superadmin') {
      return sendError(res, `${APEX_PANEL_NAME} administrator access required.`, 403);
    }
    return next();
  });
}

export function requireWebsiteOwner(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  return requireAuth(req, res, () => {
    if (!req.user.isWebsiteOwner) return sendError(res, 'Website owner access required.', 403);
    return next();
  });
}

export function requireDashboardPermission(...permissions) {
  return (req, res, next) => requireAuth(req, res, () => {
    if (isPortalRestricted(req.user, 'dashboard')) {
      return sendError(res, `Your ${APEX_PANEL_NAME} access is restricted.`, 403);
    }
    withDashboardPermissions(req.user).then((user) => {
      if (!permissions.some((permission) => hasDashboardPermission(user, permission))) {
        return sendError(res, 'You do not have permission for this dashboard feature.', 403);
      }
      req.user = user;
      return next();
    }).catch(next);
  });
}
