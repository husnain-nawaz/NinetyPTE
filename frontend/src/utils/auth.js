import { isPortalRestricted } from '../../../backend/shared/accountAccess.js';
import { APEX_PANEL_PATH, APEX_PANEL_PROFILE_PATH, isApexPanelPath } from '../../../backend/shared/apexPanel.js';
import { getPortalHomePath, hasDashboardAccess } from '../../../backend/shared/dashboardPermissions.js';
import { fetchWithServiceRetry, SESSION_CHECK_EVENT } from './fetchWithServiceRetry';

export const USER_STORAGE_KEY = 'ninetypte_user';
export const PROFILE_RESTART_NOTICE_KEY = 'ninetypte_profile_restarted';
export const SESSION_ENDED_NOTICE_KEY = 'ninetypte_session_ended';
export const AUTH_CHANGE_EVENT = 'ninetypte:auth-change';
const AUTH_PAGE_PATH_RE = /^\/(?:login|signin|signup|register)\/?$/i;
const GOOGLE_GSI_SCRIPT_ID = 'ninetypte-google-gsi';
const GOOGLE_GSI_SRC = 'https://accounts.google.com/gsi/client';
const APEX_PANEL_PROFILE_API = `/api/auth${APEX_PANEL_PROFILE_PATH}`;

let googleScriptPromise = null;
let syncSessionPromise = null;
let activeSessionCheck = null;
let logoutPromise = null;
let cachedSnapshotRaw;
let cachedSnapshotUser = null;

export function getLearningHistoryViewKey(user) {
  const { reset, purgedThrough, recoveredProfileIds } = user?.learningHistory ?? {};
  return `${user?.id ?? 'guest'}:${reset?.id ?? ''}:${reset?.status ?? ''}:${purgedThrough ?? ''}:${recoveredProfileIds?.join(',') ?? ''}`;
}
/**
 * Returns true if the given pathname points to an auth entry route.
 */
export function isAuthRoutePath(pathname = '') {
  return AUTH_PAGE_PATH_RE.test(String(pathname || '').trim());
}

/**
 * Returns the default authenticated landing dashboard path for the user.
 */
export function getDashboardHomePath(user = getStoredUser()) {
  return getPortalHomePath(user);
}

/**
 * Resolves a safe post-login redirect path, preventing redirects back to auth routes or external URLs.
 */
export function resolvePostAuthDestination(user, requestedLocation = null) {
  const fallback = getDashboardHomePath(user);
  const rawPathname =
    typeof requestedLocation === 'string'
      ? requestedLocation
      : requestedLocation?.pathname || '';
  const { search = '', hash = '' } = typeof requestedLocation === 'object' ? requestedLocation || {} : {};

  if (
    !rawPathname ||
    !rawPathname.startsWith('/') ||
    rawPathname.startsWith('//') ||
    isAuthRoutePath(rawPathname)
  ) {
    return fallback;
  }

  const [pathname] = rawPathname.split(/[?#]/, 1);
  const isApexPanel = isApexPanelPath(pathname);
  if (!canAccessApexPanel(user) && isApexPanel) {
    return fallback;
  }
  if (!isApexPanel && isPortalRestricted(user, 'student')) return fallback;

  const destination = isApexPanel ? `${APEX_PANEL_PATH}${rawPathname.slice(pathname.length)}` : rawPathname;
  return `${destination}${search}${hash}`;
}

/**
 * Memoized localStorage snapshot reader compatible with React's useSyncExternalStore.
 */
export function getAuthSnapshot() {
  if (typeof localStorage === 'undefined') {
    return null;
  }

  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (raw === cachedSnapshotRaw) {
      return cachedSnapshotUser;
    }

    cachedSnapshotRaw = raw;
    if (!raw) {
      cachedSnapshotUser = null;
      return null;
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.isLoggedIn) {
      cachedSnapshotUser = null;
      return null;
    }

    cachedSnapshotUser = parsed;
    return parsed;
  } catch {
    cachedSnapshotRaw = undefined;
    cachedSnapshotUser = null;
    return null;
  }
}

function notifyAuthChange() {
  cachedSnapshotRaw = undefined;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT));
  }
}

/**
 * Subscribes to same-tab and cross-tab auth storage changes, bfcache restores, and focus transitions.
 */
export function subscribeToAuthStore(callback) {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event) => {
    if (!event?.key || event.key === USER_STORAGE_KEY) {
      cachedSnapshotRaw = undefined;
      callback();
    }
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      cachedSnapshotRaw = undefined;
      callback();
    }
  };

  const handleGeneric = () => {
    cachedSnapshotRaw = undefined;
    callback();
  };

  window.addEventListener(AUTH_CHANGE_EVENT, handleGeneric);
  window.addEventListener('storage', handleStorage);
  window.addEventListener('pageshow', handleGeneric);
  window.addEventListener('focus', handleGeneric);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.removeEventListener(AUTH_CHANGE_EVENT, handleGeneric);
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('pageshow', handleGeneric);
    window.removeEventListener('focus', handleGeneric);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}

/**
 * Returns the currently signed-in user session object from localStorage, or null.
 */
export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.isLoggedIn) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Returns the stored JWT token for Authorization headers, or empty string.
 */
export function getAuthToken() {
  return getStoredUser()?.token || '';
}

/**
 * Checks the Super Admin role provided by the backend.
 */
export function isSuperAdmin(user = getStoredUser()) {
  return Boolean(user?.isLoggedIn && user.role === 'superadmin');
}

export function canAccessApexPanel(user = getStoredUser()) {
  return Boolean(user?.isLoggedIn && hasDashboardAccess(user));
}

/**
 * Saves an authenticated user & JWT token cleanly to localStorage and notifies subscribers.
 */
export function persistUserSession(user, token = null, { cookieAuthenticated = false } = {}) {
  if (!user || typeof user !== 'object') return null;
  const previous = getStoredUser();
  const resolvedToken = token || previous?.token || null;
  const isCookieSession = Boolean(cookieAuthenticated || (!resolvedToken && previous?.cookieAuthenticated));

  const sessionPayload = {
    ...user,
    role: user.role || 'student',
    token: resolvedToken,
    ...(isCookieSession ? { cookieAuthenticated: true } : {}),
    isLoggedIn: true,
    loginTime: new Date().toISOString(),
  };

  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(sessionPayload));
  notifyAuthChange();
  return sessionPayload;
}

function clearLocalStoredUser() {
  try {
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  notifyAuthChange();
}

function sameStoredSession(current, requested) {
  return current?.id === requested?.id && current?.token === requested?.token &&
    current?.sessionVersion === requested?.sessionVersion && current?.loginTime === requested?.loginTime;
}

function forgetEndedSession() {
  try { sessionStorage.setItem(SESSION_ENDED_NOTICE_KEY, '1'); } catch { /* Sign-out still works without session storage. */ }
  clearLocalStoredUser();
}

/**
 * Clears local state and revokes the exact session submitted to the server.
 */
export function clearUserSession() {
  const token = getAuthToken();
  if (typeof fetch === 'function' && !logoutPromise) {
    logoutPromise = fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      ...(token && { headers: { Authorization: `Bearer ${token}` } }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => {}).finally(() => { logoutPromise = null; });
  }
  clearLocalStoredUser();
}

async function apiFetchJson(url, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetchWithServiceRetry(url, {
      credentials: 'include',
      ...options,
      headers,
    });
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      message: 'Unable to reach authentication server. Please verify your connection.',
    };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  return {
    ok: response.ok && Boolean(payload?.success ?? response.ok),
    status: response.status,
    data: payload?.data ?? null,
    message: payload?.message || (response.ok ? 'Success' : 'Authentication request failed.'),
  };
}

export async function verifyDashboardSession(userId, signal) {
  const result = await apiFetchJson('/api/auth/session', { cache: 'no-store', signal });
  const { authenticated, user } = result.data || {};
  return Boolean(result.ok && authenticated && user?.id === userId && hasDashboardAccess(user));
}

export async function saveCommunityResponsePrivacy(audioPrivacy, { initializeOnly = false, signal } = {}) {
  const session = getStoredUser();
  const timeout = AbortSignal.timeout(10_000);
  const result = await apiFetchJson('/api/auth/me/audio-privacy', {
    method: 'PATCH', cache: 'no-store', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: JSON.stringify({ audioPrivacy, initializeOnly }),
  });
  if (!result.ok || typeof result.data?.audioPrivacy !== 'boolean') throw new Error(result.message);
  const current = getStoredUser();
  if (current && sameStoredSession(current, session) && (!initializeOnly || current.audioPrivacy === null)) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify({ ...current, audioPrivacy: result.data.audioPrivacy }));
    notifyAuthChange();
  }
}

export function monitorAuthSession() {
  let scheduledCheck;

  function check() {
    const session = getStoredUser();
    if (!session || activeSessionCheck || logoutPromise) return;
    activeSessionCheck = apiFetchJson('/api/auth/session?check=1', { cache: 'no-store', signal: AbortSignal.timeout(8_000) })
      .then((result) => {
        if (result.ok && result.data?.authenticated === false && sameStoredSession(getStoredUser(), session)) {
          forgetEndedSession();
        }
      })
      .finally(() => { activeSessionCheck = null; });
  }

  function checkVisible() {
    if (document.visibilityState !== 'visible' || scheduledCheck !== undefined) return;
    // The portal also verifies the full session on focus and visibility changes.
    // Let both listeners run before deciding whether a heartbeat is necessary.
    scheduledCheck = window.setTimeout(() => {
      scheduledCheck = undefined;
      if (document.visibilityState === 'visible' && !syncSessionPromise) check();
    }, 0);
  }

  window.addEventListener(SESSION_CHECK_EVENT, check);
  window.addEventListener('focus', checkVisible);
  window.addEventListener('pageshow', checkVisible);
  document.addEventListener('visibilitychange', checkVisible);
  const timer = window.setInterval(checkVisible, 10_000);
  return () => {
    window.clearTimeout(scheduledCheck);
    window.clearInterval(timer);
    window.removeEventListener(SESSION_CHECK_EVENT, check);
    window.removeEventListener('focus', checkVisible);
    window.removeEventListener('pageshow', checkVisible);
    document.removeEventListener('visibilitychange', checkVisible);
  };
}

export async function fetchApexPanelProfile(signal) {
  const result = await apiFetchJson(APEX_PANEL_PROFILE_API, { cache: 'no-store', signal });
  return result.ok && result.data?.user ? { profile: result.data } : { error: result.message };
}

export async function saveApexPanelProfile(details) {
  const session = getStoredUser();
  const result = await apiFetchJson(APEX_PANEL_PROFILE_API, { method: 'PATCH', body: JSON.stringify(details) });
  if (!result.ok || !result.data?.user) return { error: result.message };
  const active = getStoredUser();
  if (active?.id === session?.id && active?.id === result.data.user.id && active.sessionVersion === result.data.user.sessionVersion) {
    persistUserSession(result.data.user, active.token);
  }
  return { profile: result.data, message: result.message };
}

export async function updateApexPanelPassword(currentPassword, newPassword) {
  const session = getStoredUser();
  const result = await apiFetchJson(`${APEX_PANEL_PROFILE_API}/password`, {
    method: 'POST', body: JSON.stringify({ currentPassword, newPassword }),
  });
  if (!result.ok || !result.data?.user || !result.data.token) return { error: result.message };
  const active = getStoredUser();
  if (active?.id === session?.id && active?.id === result.data.user.id && active.sessionVersion === session.sessionVersion) {
    persistUserSession(result.data.user, result.data.token);
  }
  return { message: result.message };
}

/**
 * Loads public authentication config (e.g. whether Google Direct Auth is enabled and its Client ID).
 */
export async function fetchAuthConfig() {
  const fallbackClientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const result = await apiFetchJson('/api/auth/config', { method: 'GET' });
  if (!result.ok || !result.data) {
    return {
      googleEnabled: Boolean(fallbackClientId),
      googleClientId: fallbackClientId,
      allowRegistration: true,
    };
  }

  const resolvedClientId = String(result.data.googleClientId || fallbackClientId).trim();
  return {
    googleEnabled: Boolean(resolvedClientId),
    googleClientId: resolvedClientId,
    allowRegistration:
      typeof result.data.allowRegistration === 'boolean' ? result.data.allowRegistration : true,
  };
}

/**
 * Registers a new student account in MySQL (`users`) via POST /api/auth/register.
 */
export async function registerUserAccount({
  name,
  email,
  phoneCode = '+92',
  phone = '',
  password,
  confirmPassword,
  rememberMe = true,
  referralCode,
}) {
  const result = await apiFetchJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name,
      email,
      phoneCode,
      phone,
      password,
      confirmPassword,
      rememberMe,
      referralCode,
    }),
  });

  if (!result.ok || !result.data?.user) {
    return { error: result.message || 'Could not create account.' };
  }

  const session = persistUserSession(result.data.user, result.data.token);
  return {
    user: session,
    token: result.data.token,
    redirectPath: result.data.redirectPath || '/dashboard',
  };
}

/**
 * Signs an existing user (student or Super Admin) in via MySQL (`POST /api/auth/login`).
 */
export async function loginUserAccount({ email, password, rememberMe = true }) {
  const result = await apiFetchJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, rememberMe }),
  });

  if (!result.ok || !result.data?.user) {
    return { error: result.message || 'Invalid email or password.' };
  }

  const session = persistUserSession(result.data.user, result.data.token);
  const redirectPath = getDashboardHomePath(session);

  return {
    user: session,
    token: result.data.token,
    redirectPath,
  };
}

/**
 * Unified email/password auth helper dispatching to Sign Up or Sign In endpoints.
 */
export async function authenticateUser({
  mode,
  email,
  password,
  confirmPassword,
  name,
  phoneCode,
  phone,
  rememberMe = true,
  referralCode,
}) {
  if (mode === 'signup') {
    return registerUserAccount({
      name,
      email,
      phoneCode,
      phone,
      password,
      confirmPassword,
      rememberMe,
      referralCode,
    });
  }
  return loginUserAccount({ email, password, rememberMe });
}

/**
 * Sends a verified Google ID token or OAuth2 Access Token to POST /api/auth/google.
 */
export async function authenticateWithGoogle({ credential, accessToken, rememberMe = true, referralCode }) {
  const result = await apiFetchJson('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential, accessToken, rememberMe, referralCode }),
  });

  if (!result.ok || !result.data?.user) {
    return { error: result.message || 'Google Sign-In failed.' };
  }

  const session = persistUserSession(result.data.user, result.data.token);
  const redirectPath = getDashboardHomePath(session);

  return {
    user: session,
    token: result.data.token,
    redirectPath,
  };
}

/**
 * Sends a password recovery request to POST /api/auth/forgot-password.
 */
export async function requestPasswordResetEmail(email) {
  const result = await apiFetchJson('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  if (!result.ok) {
    return { error: result.message || 'Could not process password recovery request.' };
  }
  return { message: result.message };
}

/**
 * Syncs an existing client session against MySQL (`/api/auth/me`) without triggering
 * unauthenticated 401 errors for anonymous visitors or duplicate StrictMode calls.
 */
/**
 * Verifies the active session against GET /api/auth/session, recovering cookie-backed sessions
 * when localStorage was cleared and evicting forged/expired localStorage sessions.
 */
export async function restoreOrVerifySession({ force = false } = {}) {
  if (typeof window === 'undefined') return null;
  if (logoutPromise) {
    await logoutPromise;
    return getStoredUser();
  }
  if (!force && syncSessionPromise) {
    return syncSessionPromise;
  }

  const requestedSession = getStoredUser();
  const run = apiFetchJson('/api/auth/session', {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
    .then((result) => {
      const existing = getStoredUser();

      if (!result.ok || !result.data || !sameStoredSession(existing, requestedSession)) {
        return existing;
      }

      if (result.data.authenticated && result.data.user) {
        const serverUser = { ...result.data.user };
        if (serverUser.learningHistory === undefined && serverUser.id === existing?.id && existing?.learningHistory) {
          serverUser.learningHistory = existing.learningHistory;
        }
        const expectedRole = serverUser.role || 'student';

        const isAlreadySynced =
          existing &&
          existing.id === serverUser.id &&
          existing.accountNumber === serverUser.accountNumber &&
          existing.email === serverUser.email &&
          existing.name === serverUser.name &&
          existing.phoneCode === serverUser.phoneCode &&
          existing.phone === serverUser.phone &&
          existing.avatarUrl === serverUser.avatarUrl &&
          existing.authProvider === serverUser.authProvider &&
          existing.audioPrivacy === serverUser.audioPrivacy &&
          Boolean(existing.profileRestarted) === Boolean(serverUser.profileRestarted) &&
          existing.role === expectedRole &&
          Boolean(existing.isWebsiteOwner) === Boolean(serverUser.isWebsiteOwner) &&
          (existing.sessionVersion ?? 0) === (serverUser.sessionVersion ?? 0) &&
          JSON.stringify(existing.access ?? null) === JSON.stringify(serverUser.access ?? null) &&
          JSON.stringify(existing.dashboardPermissions ?? []) === JSON.stringify(serverUser.dashboardPermissions ?? []) &&
          JSON.stringify(existing.learningHistory ?? null) === JSON.stringify(serverUser.learningHistory ?? null) &&
          existing.plan === serverUser.plan &&
          Boolean(existing.token || existing.cookieAuthenticated);

        if (isAlreadySynced) {
          return existing;
        }

        return persistUserSession(serverUser, existing?.token || null, {
          cookieAuthenticated: !existing?.token,
        });
      }

      if (existing && result.data.authenticated === false) forgetEndedSession();
      return null;
    })
    .finally(() => {
      if (syncSessionPromise === run) {
        syncSessionPromise = null;
      }
    });

  syncSessionPromise = run;
  return run;
}

export async function syncAuthSessionWithServer() {
  return restoreOrVerifySession();
}

/**
 * Loads Google Identity Services client (`https://accounts.google.com/gsi/client`) cleanly once.
 */
export function loadGoogleIdentityScript() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in the browser.'));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }

  if (googleScriptPromise) {
    return googleScriptPromise;
  }

  googleScriptPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(GOOGLE_GSI_SCRIPT_ID);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google), { once: true });
      existing.addEventListener(
        'error',
        () => {
          googleScriptPromise = null;
          reject(new Error('Failed to load Google Identity script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.id = GOOGLE_GSI_SCRIPT_ID;
    script.src = GOOGLE_GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google);
      } else {
        googleScriptPromise = null;
        reject(new Error('Google Identity OAuth client did not initialize.'));
      }
    };
    script.onerror = () => {
      googleScriptPromise = null;
      reject(new Error('Unable to load Google Sign-In script. Check network or ad blockers.'));
    };
    document.head.appendChild(script);
  });

  return googleScriptPromise;
}

/**
 * Triggers Google Direct Auth OAuth2 token popup and exchanges the token on the backend.
 * Call `loadGoogleIdentityScript()` beforehand so `requestAccessToken` runs inside the click gesture.
 */
export async function startGoogleDirectLogin({ googleClientId, rememberMe = true, referralCode } = {}) {
  const clientId = String(googleClientId || import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (!clientId) {
    return {
      error:
        'Google Direct Auth is not configured yet. Add GOOGLE_CLIENT_ID to backend/.env or Hostinger environment variables.',
    };
  }

  let googleApi = typeof window !== 'undefined' ? window.google : null;
  if (!googleApi?.accounts?.oauth2) {
    try {
      googleApi = await loadGoogleIdentityScript();
    } catch (err) {
      return { error: err.message || 'Unable to load Google Sign-In.' };
    }
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    try {
      const tokenClient = googleApi.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse?.error || !tokenResponse?.access_token) {
            finish({
              error: tokenResponse?.error_description || 'Google Sign-In was cancelled or failed.',
            });
            return;
          }
          const authResult = await authenticateWithGoogle({
            accessToken: tokenResponse.access_token,
            rememberMe,
            referralCode,
          });
          finish(authResult);
        },
        error_callback: (err) => {
          if (err?.type === 'popup_closed') {
            finish({ error: 'Google Sign-In popup was closed before completing.' });
            return;
          }
          finish({
            error:
              'Google Sign-In popup could not open. Please allow popups for this site and verify your authorized origins.',
          });
        },
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      finish({ error: err.message || 'Unable to start Google Sign-In.' });
    }
  });
}
