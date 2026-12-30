import { getPortalHomePath, hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { accountKeyFromNumber } from '../../shared/accountNumber.js';
import { getStudentLearningHistory } from '../learning-data/learningDataReset.js';
import { env } from '../../config/env.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readRequestNetwork } from '../../shared/requestNetwork.js';
import { findUiControlByKey } from '../ui-control/uiControl.model.js';
import { writeAdminAuditLog, writeAuthSecurityLog } from '../logs/logs.model.js';
import { withSessionDashboardPermissions } from '../roles/roles.model.js';
import { resolveSignupReferral } from '../promo/promo.model.js';
import { extractSessionCookie, extractTokenFromRequest } from './auth.middleware.js';
import { findActiveAccountIdByNumber } from './accountNumbers.model.js';
import {
  createLocalUser,
  createPasswordResetRequest,
  ensureUsersTable,
  findApexPanelProfile,
  findApexPanelProfilePhoto,
  findUserByEmailWithSecret,
  findDirectoryAccount,
  findWebsiteAdministratorCandidate,
  listAdminUsers,
  listWebsiteAdministrators,
  parseDirectoryAccountId,
  revokeLoginSession,
  setWebsiteAdministrator,
  startPasswordSession,
  updateApexPanelPassword,
  updateApexPanelProfile,
  updateCommunityAudioPrivacy,
  upsertGoogleUser,
} from './auth.model.js';
import { getAccountBilling, getAccountLearning } from './userDirectoryData.js';
import {
  AUTH_COOKIE_NAME,
  buildAuthCookieOptions,
  hashPassword,
  isSuperAdminEmail,
  signAuthToken,
  verifyAuthToken,
  verifyGoogleToken,
  verifyPassword,
} from './auth.service.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EDITABLE_APEX_PANEL_PROFILE_FIELDS = new Set(['name', 'phoneCode', 'phone', 'address', 'photoData']);
const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = {
  'image/jpeg': (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/png': (bytes) => bytes.length >= 8 && bytes.readBigUInt64BE() === 0x89504e470d0a1a0an,
  'image/webp': (bytes) => bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
};

function validEmail(email) {
  return typeof email === 'string' && email.length <= 190 && EMAIL_REGEX.test(email);
}

async function resolveGoogleClientId() {
  if (env.googleClientId) return env.googleClientId;
  try {
    const ctrl = await findUiControlByKey('auth_settings');
    return String(ctrl?.config?.googleClientId || '').trim();
  } catch {
    return '';
  }
}

function attachSessionCookie(res, token, rememberMe = true) {
  const maxAgeMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  res.cookie(AUTH_COOKIE_NAME, token, buildAuthCookieOptions(maxAgeMs));
}

function logAuthEvent(req, eventType, email, details = {}) {
  const { clientIp, viaLocalProxy } = readRequestNetwork(req);
  writeAuthSecurityLog({
    email: email || null,
    eventType,
    ipAddress: clientIp,
    userAgent: req.headers?.['user-agent'] || null,
    details: !clientIp && viaLocalProxy ? { ...details, ipCapture: 'proxy_missing' } : details,
  }).catch(() => {});
}

/**
 * GET /api/auth/config — exposes live public auth settings (e.g., Google OAuth client ID).
 */
export const getAuthConfig = asyncHandler(async (_req, res) => {
  const googleClientId = await resolveGoogleClientId();
  let allowRegistration = true;
  try {
    const ctrl = await findUiControlByKey('auth_settings');
    if (ctrl?.config && typeof ctrl.config.allowRegistration === 'boolean') {
      allowRegistration = ctrl.config.allowRegistration;
    }
  } catch {
    // Default open registration if UI controls table unavailable
  }

  return sendSuccess(
    res,
    {
      googleEnabled: Boolean(googleClientId),
      googleClientId,
      allowRegistration,
    },
    'Loaded authentication configuration'
  );
});

/**
 * POST /api/auth/register — creates a new student account in MySQL.
 */
export const registerUser = asyncHandler(async (req, res) => {
  const { name, email, phoneCode = '+92', phone = '', password, confirmPassword, rememberMe = true, referralCode } = req.body || {};

  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';

  if (trimmedName.length < 2 || trimmedName.length > 120) {
    return sendError(res, 'Please enter a name between 2 and 120 characters.', 400);
  }
  if (!validEmail(trimmedEmail)) {
    return sendError(res, 'Please enter a valid email address.', 400);
  }
  if (isSuperAdminEmail(trimmedEmail)) {
    return sendError(res, 'This email belongs to the administrator account. Please switch to Sign In.', 403);
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 256) {
    return sendError(res, 'Password must be between 6 and 256 characters long.', 400);
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return sendError(res, 'Passwords do not match.', 400);
  }
  if (typeof phoneCode !== 'string' || phoneCode.length > 16 || typeof phone !== 'string' || phone.length > 40) {
    return sendError(res, 'Invalid phone number.', 400);
  }

  await ensureUsersTable();
  const existing = await findUserByEmailWithSecret(trimmedEmail);
  if (existing) {
    return sendError(res, 'An account with this email already exists.', 409);
  }

  const referral = await resolveSignupReferral(referralCode);
  const passwordHash = hashPassword(password);
  const user = await createLocalUser({
    name: trimmedName,
    email: trimmedEmail,
    phoneCode,
    phone,
    passwordHash,
    referral,
  });
  if (!user) return sendError(res, 'Account created. Please sign in to continue.', 409);

  const expiresInSec = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
  const token = signAuthToken(user, expiresInSec);
  attachSessionCookie(res, token, Boolean(rememberMe));
  logAuthEvent(req, 'register_success', user.email, { userId: user.id });

  return sendSuccess(
    res,
    { user, token, redirectPath: getPortalHomePath(user) },
    'Account created successfully',
    201
  );
});

/**
 * POST /api/auth/login — authenticates email & password against MySQL `users`.
 */
export const loginUser = asyncHandler(async (req, res) => {
  const { email, password, rememberMe = true } = req.body || {};

  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  if (!validEmail(trimmedEmail) || typeof password !== 'string' || !password || password.length > 256) {
    return sendError(res, 'Please enter your email address and password.', 400);
  }

  await ensureUsersTable();
  const userRecord = await findUserByEmailWithSecret(trimmedEmail);
  if (!userRecord) {
    logAuthEvent(req, 'login_failed', trimmedEmail, { reason: 'not_found' });
    return sendError(res, 'Invalid email or password.', 401);
  }

  const valid = verifyPassword(password, userRecord.passwordHash);
  if (!valid) {
    logAuthEvent(req, 'login_failed', trimmedEmail, { reason: 'invalid_password' });
    return sendError(res, 'Invalid email or password.', 401);
  }

  const current = await startPasswordSession(userRecord.id, userRecord.passwordHash);
  if (!current) return sendError(res, 'Invalid email or password.', 401);
  const user = await withSessionDashboardPermissions(current);
  const expiresInSec = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
  const token = signAuthToken(user, expiresInSec);
  attachSessionCookie(res, token, Boolean(rememberMe));
  logAuthEvent(req, 'login_success', user.email, { userId: user.id, role: user.role });

  return sendSuccess(
    res,
    { user, token, redirectPath: getPortalHomePath(user) },
    'Signed in successfully'
  );
});

/**
 * POST /api/auth/google — authenticates a verified Google ID token or Access Token directly.
 */
export const googleDirectAuth = asyncHandler(async (req, res) => {
  const { credential, accessToken, rememberMe = true, referralCode } = req.body || {};
  const tokenToVerify = credential || accessToken;
  if (typeof tokenToVerify !== 'string' || !tokenToVerify || tokenToVerify.length > 8192) {
    return sendError(res, 'A valid Google credential or access token is required.', 400);
  }

  await ensureUsersTable();
  const expectedClientId = await resolveGoogleClientId();
  let googleProfile;
  try {
    googleProfile = await verifyGoogleToken({ credential, accessToken, expectedClientId });
  } catch (err) {
    logAuthEvent(req, 'google_failed', null, { error: err.message });
    const safeMsg =
      err?.message === 'Google account email is not verified.'
        ? err.message
        : 'Google sign-in could not be verified. Please try again.';
    return sendError(res, safeMsg, 401);
  }

  const user = await withSessionDashboardPermissions(await upsertGoogleUser(googleProfile, () => resolveSignupReferral(referralCode)));
  if (!user) return sendError(res, 'Google sign-in is unavailable for this account.', 401);
  const expiresInSec = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
  const token = signAuthToken(user, expiresInSec);
  attachSessionCookie(res, token, Boolean(rememberMe));
  logAuthEvent(req, 'google_success', user.email, { userId: user.id });

  return sendSuccess(
    res,
    { user, token, redirectPath: getPortalHomePath(user) },
    'Google authentication successful'
  );
});

/**
 * GET /api/auth/me — returns the currently authenticated user from MySQL.
 */
export const getCurrentUser = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, { user: await withSessionDashboardPermissions(req.user) }, 'Authenticated user loaded');
});

export const saveCommunityAudioPrivacy = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { audioPrivacy, initializeOnly = false } = req.body ?? {};
  if (typeof audioPrivacy !== 'boolean' || typeof initializeOnly !== 'boolean') {
    return sendError(res, 'Choose a valid response privacy setting.', 400);
  }
  const user = await updateCommunityAudioPrivacy(req.user, audioPrivacy, initializeOnly);
  if (!user) return sendError(res, 'Your session has changed. Please sign in again.', 401);
  return sendSuccess(res, { audioPrivacy: user.audioPrivacy });
});

export const getApexPanelProfile = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const profile = await findApexPanelProfile(req.user);
  if (!profile) return sendError(res, 'Your session has changed. Please sign in again.', 401);
  return sendSuccess(res, profile);
});

export const saveApexPanelProfile = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const body = req.body || {};
  if (Object.keys(body).some((field) => !EDITABLE_APEX_PANEL_PROFILE_FIELDS.has(field))) {
    return sendError(res, 'Only your name, phone details, address, and profile photo can be edited here.', 400);
  }

  const { name, phoneCode, phone, address, photoData } = body;
  const displayName = typeof name === 'string' ? name.trim() : '';
  if (displayName.length < 2 || displayName.length > 120) {
    return sendError(res, 'Please enter a name between 2 and 120 characters.', 400);
  }
  if (typeof phoneCode !== 'string' || !/^\+\d{1,4}$/.test(phoneCode.trim()) || typeof phone !== 'string' || phone.length > 40) {
    return sendError(res, 'Please enter a valid dialing code and phone number.', 400);
  }
  if (typeof address !== 'string' || address.length > 500) {
    return sendError(res, 'Please enter an address of 500 characters or fewer.', 400);
  }

  let photo = photoData;
  if (photoData != null) {
    const validPhoto = typeof photoData === 'string' && photoData.length <= 64 + 4 * Math.ceil(MAX_PROFILE_PHOTO_BYTES / 3)
      && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(photoData);
    photo = validPhoto && Buffer.from(validPhoto[2], 'base64');
    if (!photo || photo.length > MAX_PROFILE_PHOTO_BYTES || !PROFILE_PHOTO_TYPES[validPhoto[1]](photo)) {
      return sendError(res, 'Choose a JPEG, PNG, or WebP image up to 2 MB.', 400);
    }
  }

  const profile = await updateApexPanelProfile(req.user, {
    name: displayName, phoneCode: phoneCode.trim(), phone: phone.trim(), address: address.trim(), photo,
  });
  if (!profile) return sendError(res, 'Your session has changed. Please sign in again.', 401);
  return sendSuccess(res, profile, 'Profile saved.');
});

export const getApexPanelProfilePhoto = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { photoKey } = req.params;
  const bytes = /^[a-f0-9-]{36}$/.test(photoKey) && await findApexPanelProfilePhoto(req.user, photoKey);
  const contentType = bytes && Object.keys(PROFILE_PHOTO_TYPES).find((type) => PROFILE_PHOTO_TYPES[type](bytes));
  if (!contentType) return sendError(res, 'Profile photo not found.', 404);
  return res.type(contentType).send(bytes);
});

export const changeApexPanelPassword = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 256) {
    return sendError(res, 'Enter your current password.', 400);
  }
  if (typeof newPassword !== 'string' || newPassword.length < 16 || newPassword.length > 256) {
    return sendError(res, 'Choose a new password between 16 and 256 characters.', 400);
  }
  if (currentPassword === newPassword) return sendError(res, 'Choose a different password.', 400);

  const claims = verifyAuthToken(extractTokenFromRequest(req));
  if (!claims) return sendError(res, 'Your session has expired. Please sign in again.', 401);
  const record = await findUserByEmailWithSecret(req.user.email);
  if (record?.id !== req.user.id || record.sessionVersion !== req.user.sessionVersion) {
    return sendError(res, 'Your session has changed. Please sign in again.', 401);
  }
  if (!record.passwordHash) return sendError(res, 'This account signs in through Google and has no local password.', 409);
  if (!verifyPassword(currentPassword, record.passwordHash)) {
    logAuthEvent(req, 'password_change_failed', req.user.email, { userId: req.user.id });
    return sendError(res, 'The current password is incorrect.', 400);
  }
  if (!await updateApexPanelPassword(req.user, record.passwordHash, hashPassword(newPassword))) {
    return sendError(res, 'Your session has changed. Please sign in again.', 401);
  }

  const user = { ...req.user, sessionVersion: req.user.sessionVersion + 1 };
  const remainingSeconds = Math.max(1, claims.exp - Math.floor(Date.now() / 1000));
  const token = signAuthToken(user, remainingSeconds);
  res.cookie(AUTH_COOKIE_NAME, token, buildAuthCookieOptions(remainingSeconds * 1000));
  logAuthEvent(req, 'password_changed', user.email, { userId: user.id });
  return sendSuccess(res, { user, token }, 'Password updated. Other sessions were signed out.');
});

export const getWebsiteAdministrators = asyncHandler(async (req, res) => {
  const { id, name, email } = req.user;
  return sendSuccess(res, { owner: { id, name, email }, administrators: await listWebsiteAdministrators() });
});

export const getWebsiteAdministratorCandidate = asyncHandler(async (req, res) => {
  const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
  if (!validEmail(email)) return sendError(res, 'Enter the email address of an existing account.');
  return sendSuccess(res, await findWebsiteAdministratorCandidate(email));
});

export const changeWebsiteAdministrator = asyncHandler(async (req, res) => {
  const id = parseDirectoryAccountId(req.params.userId);
  const { enabled, version } = req.body || {};
  if (!id || typeof enabled !== 'boolean' || !Number.isSafeInteger(version) || version < 0 || version > 0xffffffff) {
    return sendError(res, 'Invalid administrator change.');
  }
  const account = await setWebsiteAdministrator(req.user, id, { enabled, version });
  writeAdminAuditLog({
    adminUserId: req.user.id,
    action: enabled ? 'grant_website_administrator' : 'revoke_website_administrator',
    targetType: 'users',
    targetKey: String(id),
    details: { email: account.email },
    ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, account);
});

const directorySegments = new Set(['no-practice', 'plan-expiring', 'payment-pending']);
const listUsers = (deleted) => asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const includeBilling = hasDashboardPermission(req.user, 'users.billing');
  const segment = req.query.segment || '';
  if (segment && !directorySegments.has(segment)) return sendError(res, 'Unknown support filter.');
  if (segment && segment !== 'no-practice' && !includeBilling) return sendError(res, 'User billing access is required.', 403);
  const data = await listAdminUsers({
    search: typeof req.query.search === 'string' ? req.query.search : '',
    role: typeof req.query.role === 'string' ? req.query.role : 'all',
    provider: typeof req.query.provider === 'string' ? req.query.provider : 'all',
    activity: deleted ? 'all' : typeof req.query.activity === 'string' ? req.query.activity : 'all',
    sort: typeof req.query.sort === 'string' ? req.query.sort : 'recent_login',
    page: req.query.page,
    pageSize: req.query.pageSize,
    status: typeof req.query.status === 'string' ? req.query.status : 'all',
    includeModeration: req.user.role === 'superadmin',
    includeBilling,
    segment,
    deleted,
  });
  return sendSuccess(res, data, 'Loaded users directory');
});

export const listRegisteredUsers = listUsers(false);
export const listDeletedUsers = listUsers(true);

const readAccount = (readDetails) => asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const reference = req.params.userId;
  const internalId = parseDirectoryAccountId(reference);
  if (!internalId && !accountKeyFromNumber(reference)) return sendError(res, 'Invalid account number.');
  const id = internalId ?? await findActiveAccountIdByNumber(reference);
  if (!id) return sendError(res, 'User account not found.', 404);
  const account = await findDirectoryAccount(id, req.user.role === 'superadmin');
  if (!account) return sendError(res, 'User account not found.', 404);
  return sendSuccess(res, readDetails ? await readDetails(id) : account);
});

export const readDirectoryAccount = readAccount();
export const readDirectoryLearning = readAccount(getAccountLearning);
export const readDirectoryBilling = readAccount(getAccountBilling);

/**
 * GET /api/auth/session — non-erroring session probe so guests never receive a 401
 * while authenticated users holding an HttpOnly cookie can recover client state.
 */
export const getSessionStatus = asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.vary('Cookie');
  res.vary('Authorization');

  if (req.query?.check === '1') return sendSuccess(res, { authenticated: Boolean(req.user) });

  if (!req.user) {
    return sendSuccess(
      res,
      { authenticated: false, user: null, redirectPath: null },
      'No active session'
    );
  }

  const [user, learningHistory] = await Promise.all([
    withSessionDashboardPermissions(req.user), getStudentLearningHistory(req.user.id).catch(() => null),
  ]);
  return sendSuccess(
    res,
    {
      authenticated: true,
      user: learningHistory ? { ...user, learningHistory } : user,
      redirectPath: getPortalHomePath(user),
    },
    'Active session verified'
  );
});

/**
 * POST /api/auth/logout — revokes the submitted session and clears its cookie.
 */
export const logoutUser = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const token = extractTokenFromRequest(req);
  const claims = verifyAuthToken(token);
  if (claims) await revokeLoginSession(claims.sub, claims.sessionVersion);
  if (token && token === extractSessionCookie(req)) res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  return sendSuccess(res, { loggedOut: true }, 'Signed out successfully');
});

/**
 * POST /api/auth/forgot-password — records a reset request cleanly in MySQL.
 */
export const requestPasswordReset = asyncHandler(async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (!validEmail(email)) {
    return sendError(res, 'Please enter a valid email address.', 400);
  }

  await ensureUsersTable();
  const user = await findUserByEmailWithSecret(email);
  if (user && !user.deletedAt && user.role !== 'superadmin') {
    await createPasswordResetRequest(user.id);
    logAuthEvent(req, 'password_reset_requested', email, { userId: user.id });
  }

  return sendSuccess(
    res,
    { requested: true },
    'If an account exists for that email, password recovery instructions have been generated.'
  );
});
