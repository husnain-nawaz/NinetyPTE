import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export const AUTH_COOKIE_NAME = 'ninetypte_token';
// Earlier tokens could share one generation across multiple sign-ins.
const SESSION_POLICY = 'single-login';

const sessionKey = crypto.createHmac('sha256', env.jwtSecret).update('ninetypte/session/v2').digest();

export function isSuperAdminEmail(email) {
  return Boolean(env.superAdminEmail) && typeof email === 'string' && email.trim().toLowerCase() === env.superAdminEmail;
}

function toBase64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Hashes a plain password with a random 16-byte salt using Node native scrypt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a plain password against a `salt:derivedHex` scrypt hash in constant time.
 */
export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(storedHash)) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, keyBuf.length);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

/**
 * Signs an HS256 JWT containing user identity and role.
 */
export function signAuthToken(user, expiresInSeconds = 60 * 60 * 24 * 7) {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionVersion: user.sessionVersion,
      sessionPolicy: SESSION_POLICY,
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const signingInput = `${header}.${payload}`;
  const sig = crypto
    .createHmac('sha256', sessionKey)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${signingInput}.${sig}`;
}

/**
 * Verifies an HS256 JWT and returns decoded claims, or null when invalid/expired.
 */
export function verifyAuthToken(token) {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', sessionKey)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const header = JSON.parse(fromBase64Url(headerB64));
    const claims = JSON.parse(fromBase64Url(payloadB64));
    const now = Math.floor(Date.now() / 1000);
    if (header?.alg !== 'HS256' || !Number.isSafeInteger(claims?.sub) || claims.sub < 1 ||
        claims.sessionPolicy !== SESSION_POLICY || !Number.isSafeInteger(claims.sessionVersion) || claims.sessionVersion < 1 ||
        !Number.isSafeInteger(claims.exp) || claims.exp <= now) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

/**
 * Verifies a Google ID Token (`credential`) or OAuth2 Access Token (`accessToken`) directly with Google APIs.
 */
export async function verifyGoogleToken({ credential, accessToken, expectedClientId }) {
  if (!expectedClientId) throw new Error('Google Sign-In is unavailable.');
  if (credential) {
    const resp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!resp.ok) {
      throw new Error('Invalid or expired Google credential token.');
    }
    const info = await resp.json();
    if (info.aud !== expectedClientId) {
      throw new Error('Google token client ID mismatch.');
    }
    if (!info.sub || !info.email || (info.email_verified !== 'true' && info.email_verified !== true)) {
      throw new Error('Google account email is not verified.');
    }
    return {
      googleId: String(info.sub),
      email: info.email.trim(),
      name: (info.name || info.email.split('@')[0] || 'Student').trim(),
      avatarUrl: info.picture || null,
    };
  }

  if (accessToken) {
    const [tokenInfoResp, userInfoResp] = await Promise.all([
      fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`, {
        signal: AbortSignal.timeout(8000),
      }),
      fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8000),
      }),
    ]);

    if (!tokenInfoResp.ok || !userInfoResp.ok) {
      throw new Error('Invalid or expired Google access token.');
    }

    const tokenInfo = await tokenInfoResp.json();
    if ((tokenInfo.aud ?? tokenInfo.audience ?? tokenInfo.issued_to) !== expectedClientId) {
      throw new Error('Google access token audience mismatch.');
    }

    const profile = await userInfoResp.json();
    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      throw new Error('Google account email is not verified.');
    }

    return {
      googleId: String(profile.sub),
      email: profile.email.trim(),
      name: (profile.name || profile.given_name || profile.email.split('@')[0] || 'Student').trim(),
      avatarUrl: profile.picture || null,
    };
  }

  throw new Error('Google credential or accessToken is required.');
}

/**
 * Formats cookie header options cleanly for localhost vs HTTPS production hosts.
 */
export function buildAuthCookieOptions(maxAgeMs) {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: maxAgeMs,
  };
}
