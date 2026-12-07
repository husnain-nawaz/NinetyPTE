import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import apiRouter from './modules/index.js';
import { extractTokenFromRequest } from './modules/auth/auth.middleware.js';
import { findUserById } from './modules/auth/auth.model.js';
import { AUTH_COOKIE_NAME, verifyAuthToken } from './modules/auth/auth.service.js';
import { errorHandler, notFoundHandler } from './shared/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const FRONTEND_CANDIDATE_DIRS = [
  path.resolve(__dirname, 'public'),
  path.resolve(__dirname, '../frontend/dist'),
  path.resolve(__dirname, '../dist'),
  path.resolve(process.cwd(), 'frontend/dist'),
  path.resolve(process.cwd(), 'backend/public'),
  path.resolve(process.cwd(), 'dist'),
];

function resolveFrontendDistDir() {
  return (
    FRONTEND_CANDIDATE_DIRS.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) || null
  );
}

const allowedOrigins = (env.corsOrigin || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function isTrustedOrigin(req, origin) {
  if (allowedOrigins.includes(origin)) return true;
  try {
    const url = new URL(origin);
    return ['http:', 'https:'].includes(url.protocol) && url.host === req.get('host')?.toLowerCase();
  } catch {
    return false;
  }
}

app.use(cors((req, callback) => {
  const origin = req.get('Origin');
  const trusted = Boolean(origin && isTrustedOrigin(req, origin));
  callback(null, { origin: trusted || (allowedOrigins.includes('*') ? '*' : false), credentials: trusted });
}));
app.use('/api', (req, res, next) => {
  const origin = req.get('Origin');
  if (origin && req.headers.cookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isTrustedOrigin(req, origin)) {
    return res.status(403).json({ success: false, message: 'Request origin is not allowed.' });
  }
  return next();
});
const parseJson = express.json({ limit: '10mb' });
app.use((req, res, next) => {
  // The media route parses its base64 body after authorization.
  if (req.method === 'POST' && /^\/api\/media\/upload\/?$/i.test(req.path)) return next();
  return parseJson(req, res, next);
});

// Backend REST API routes
app.use('/api', apiRouter);
app.use('/api', notFoundHandler);

// Serve built React landing page & portal SPA from backend/public or frontend/dist
let cachedStaticDir = null;
let cachedStaticMiddleware = null;

function getStaticMiddleware() {
  const dir = resolveFrontendDistDir();
  if (!dir) return null;
  if (dir !== cachedStaticDir || !cachedStaticMiddleware) {
    cachedStaticDir = dir;
    cachedStaticMiddleware = express.static(dir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(`${path.sep}index.html`) || filePath.endsWith('/index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        }
      },
    });
  }
  return { dir, middleware: cachedStaticMiddleware };
}

app.use((req, res, next) => {
  const resolved = getStaticMiddleware();
  if (!resolved) return next();
  return resolved.middleware(req, res, next);
});

const AUTH_PAGE_PATH_RE = /^\/(?:login|signin|signup|register)\/?$/i;

// Prevent already-authenticated users from reaching auth pages by any direct URL, link, or reload
app.get(AUTH_PAGE_PATH_RE, async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Vary', 'Cookie');

  const token = extractTokenFromRequest(req);
  if (token) {
    try {
      const claims = await verifyAuthToken(token);
      const userId = claims?.sub ?? claims?.id;
      const user = userId ? await findUserById(userId) : null;
      if (user) {
        const destination = user.role === 'superadmin' ? '/super-dashboard' : '/dashboard';
        return res.redirect(302, destination);
      }
      res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    } catch {
      res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    }
  }

  return next();
});

app.get('*', (req, res, next) => {
  const resolved = getStaticMiddleware();
  if (resolved) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    return res.sendFile(path.join(resolved.dir, 'index.html'));
  }
  if (req.path === '/' || AUTH_PAGE_PATH_RE.test(req.path) || /^\/(?:dashboard|super-dashboard)(?:\/|$)/i.test(req.path)) {
    console.error('[NinetyPTE] Frontend build (dist/index.html) not found. Run "npm run build" to generate the UI bundle.');
    return res.status(503).json({
      success: false,
      message: 'The portal is updating right now. Please refresh in a moment.',
    });
  }
  return next();
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
