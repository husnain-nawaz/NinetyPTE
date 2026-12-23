import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import apiRouter from './modules/index.js';
import { extractTokenFromRequest, getRequestSessionUser } from './modules/auth/auth.middleware.js';
import { AUTH_COOKIE_NAME } from './modules/auth/auth.service.js';
import { withSessionDashboardPermissions } from './modules/roles/roles.model.js';
import { getPublicPageHead, listSitemapPages } from './modules/cms/cms.model.js';
import { renderPageHeadHtml, renderSitemapXml } from './modules/cms/pageHeadHtml.js';
import { getSeoRedirectMap } from './modules/cms/seoRedirects.model.js';
import { serveSiteFavicon } from './modules/ui-control/siteFavicon.js';
import { getSiteSearchIndexingBlocked } from './modules/ui-control/siteSearchVisibility.js';
import { asyncHandler } from './shared/apiResponse.js';
import { APEX_PANEL_PATH, isApexPanelPath, LEGACY_APEX_PANEL_PATHS } from './shared/apexPanel.js';
import { getBlogPageSeo, getLegacyBlogPost } from './shared/blogPages.js';
import { getManagedPuckPagePath, getPublicCmsPagePath } from './shared/cmsPages.js';
import { getPortalHomePath } from './shared/dashboardPermissions.js';
import { errorHandler, notFoundHandler } from './shared/errorHandler.js';
import { NON_PUBLIC_ROBOTS, resolvePageHead } from './shared/pageSeo.js';
import { normalizeSeoRedirectPath } from './shared/seoRedirects.js';
import { SITE_FAVICON_PATH } from './shared/siteFavicon.js';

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
  res.setHeader('X-Robots-Tag', NON_PUBLIC_ROBOTS);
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

app.get(SITE_FAVICON_PATH, serveSiteFavicon);

app.get(LEGACY_APEX_PANEL_PATHS, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', NON_PUBLIC_ROBOTS);
  return res.redirect(302, `${APEX_PANEL_PATH}${req.url.slice(req.path.length)}`);
});

app.get('/robots.txt', (req, res) => {
  const origin = requestOrigin(req);
  if (!origin) return res.sendStatus(400);
  return res.type('text/plain').send(`User-agent: *\nSitemap: ${origin}/sitemap.xml\n`);
});

app.get('/sitemap.xml', asyncHandler(async (req, res) => {
  const origin = requestOrigin(req);
  if (!origin) return res.sendStatus(400);
  const blocked = await loadSearchIndexingBlocked();
  const [pages, redirects] = blocked ? [[], new Map()] : await Promise.all([listSitemapPages(), getSeoRedirectMap()]);
  res.setHeader('Cache-Control', 'no-cache');
  return res.type('application/xml').send(renderSitemapXml(pages, origin, redirects));
}));

// Serve built React landing page & portal SPA from backend/public or frontend/dist
let cachedStaticDir = null;
let cachedStaticMiddleware = null;

function getStaticMiddleware() {
  const dir = resolveFrontendDistDir();
  if (!dir) return null;
  if (dir !== cachedStaticDir || !cachedStaticMiddleware) {
    cachedStaticDir = dir;
    cachedStaticMiddleware = express.static(dir, {
      index: false,
      setHeaders: (res, filePath) => {
        if (path.extname(filePath).toLowerCase() === '.html') res.setHeader('X-Robots-Tag', NON_PUBLIC_ROBOTS);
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
  res.setHeader('X-Robots-Tag', NON_PUBLIC_ROBOTS);
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Vary', 'Cookie');

  const token = extractTokenFromRequest(req);
  if (token) {
    try {
      const user = await getRequestSessionUser(req);
      if (user) {
        const destination = getPortalHomePath(await withSessionDashboardPermissions(user));
        return res.redirect(302, destination);
      }
      res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    } catch {
      res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    }
  }

  return next();
});

function requestOrigin(req) {
  const host = req.get('host');
  if (!host || !/^[\w.:[\]-]+$/.test(host)) return null;
  const forwardedProtocol = req.get('x-forwarded-proto')?.split(',')[0].trim();
  const scheme = req.secure || forwardedProtocol === 'https' || env.nodeEnv === 'production' ? 'https' : 'http';
  try {
    return new URL(`${scheme}://${host}`).origin;
  } catch {
    return null;
  }
}

async function loadSeoData(promise) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), 1500); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadSearchIndexingBlocked() {
  const blocked = await loadSeoData(getSiteSearchIndexingBlocked().catch(() => null));
  return blocked !== false;
}

app.get('*', asyncHandler(async (req, res, next) => {
  const pagePath = getPublicCmsPagePath(req.path);
  const origin = pagePath && requestOrigin(req);
  const apexPanel = isApexPanelPath(req.path);
  if (!origin) res.setHeader('X-Robots-Tag', NON_PUBLIC_ROBOTS);

  const resolved = getStaticMiddleware();
  if (resolved) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const indexFile = path.join(resolved.dir, 'index.html');
    if (!origin) {
      const path = apexPanel ? APEX_PANEL_PATH : '';
      const [html, blockSearchIndexing] = await Promise.all([
        fs.promises.readFile(indexFile, 'utf8'),
        loadSearchIndexingBlocked(),
      ]);
      return res.type('html').send(renderPageHeadHtml(html, path, resolvePageHead({ path }), blockSearchIndexing));
    }

    const isPreview = Object.hasOwn(req.query, 'power-seo-preview');
    const [html, published, redirects, blockSearchIndexing] = await Promise.all([
      fs.promises.readFile(indexFile, 'utf8'),
      loadSeoData(getPublicPageHead(pagePath)),
      isPreview ? null : loadSeoData(getSeoRedirectMap()),
      loadSearchIndexingBlocked(),
    ]);
    const redirect = redirects?.get(normalizeSeoRedirectPath(req.path));
    if (redirect?.status === 410) return res.status(410).type('text/plain').send('This page is no longer available.');
    if (redirect) return res.redirect(redirect.status, redirect.to);
    const legacyPost = getLegacyBlogPost(pagePath);
    const missing = Boolean(getManagedPuckPagePath(pagePath) && !legacyPost && !published?.hasBlocks);
    const seo = published?.seo ?? (legacyPost ? getBlogPageSeo(pagePath) : undefined);
    const head = resolvePageHead({ path: pagePath, origin, seo, missing, blockSearchIndexing });
    if (isPreview) res.setHeader('X-Robots-Tag', NON_PUBLIC_ROBOTS);
    else if (head.robots.startsWith('noindex')) res.setHeader('X-Robots-Tag', head.robots);
    return res.status(missing && published ? 404 : 200).type('html').send(renderPageHeadHtml(html, pagePath, head, blockSearchIndexing));
  }
  if (req.path === '/' || AUTH_PAGE_PATH_RE.test(req.path) || apexPanel || /^\/dashboard(?:\/|$)/i.test(req.path)) {
    console.error('[NinetyPTE] Frontend build (dist/index.html) not found. Run "npm run build" to generate the UI bundle.');
    return res.status(503).json({
      success: false,
      message: 'The portal is updating right now. Please refresh in a moment.',
    });
  }
  return next();
}));

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
