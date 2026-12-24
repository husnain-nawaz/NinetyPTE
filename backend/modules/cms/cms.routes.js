import { Router } from 'express';
import { canEditDashboardPage, hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { getLegacyBlogPost } from '../../shared/blogPages.js';
import { BLOG_PAGE_PREFIX, getBlogPagePath, getLandingPagePath, getManagedPermalink, getManagedPuckPagePath, getPublicCmsPagePath, LANDING_NAME_MAX_LENGTH, LANDING_PAGE_PREFIX } from '../../shared/cmsPages.js';
import { normalizeJobApplication, normalizeJobListing } from '../../shared/jobListings.js';
import { normalizePageSeo } from '../../shared/pageSeo.js';
import { normalizePuckContent } from '../../shared/puckContent.js';
import { normalizeSeoRedirects } from '../../shared/seoRedirects.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { requireAuth, requireDashboardPermission, requireSuperAdmin } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { createJobListing, getJobApplicationStore, listJobApplications, listJobListings, saveJobApplication } from './jobListings.model.js';
import { getSeoRedirectSettings, saveSeoRedirectSettings } from './seoRedirects.model.js';
import {
  createManagedPuckPage,
  deletePuckPage,
  ensureCmsTables,
  getPageSeoSettings,
  getPuckPage,
  listBlogPosts,
  listPublishedBlogPages,
  listPuckPages,
  listSitemapPages,
  listStrategyVideos,
  listStudyTools,
  listTrashedPuckPages,
  publishPuckPage,
  purgePuckPage,
  restorePuckPage,
  savePageSeoSettings,
  updateLandingPage,
  upsertStudyToolItem,
} from './cms.model.js';

const cmsRouter = Router();
const requireBlog = requireDashboardPermission('blog');
const requirePages = requireDashboardPermission('pages');
const requirePageEditor = requireDashboardPermission('pages', 'puck-editor');
const requireSeo = requireDashboardPermission('power-seo');

cmsRouter.get('/jobs', asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, await listJobListings());
}));

cmsRouter.post('/jobs', requireSuperAdmin, asyncHandler(async (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id.toLowerCase() : '';
  if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(id)) {
    return sendError(res, 'A valid job ID is required.');
  }
  const { job, error } = normalizeJobListing(req.body);
  if (error) return sendError(res, error);
  const saved = await createJobListing(id, job);
  return saved ? sendSuccess(res, saved, 'Job published.', 201) : sendError(res, 'This job ID is already in use.', 409);
}));

cmsRouter.post('/jobs/:id/applications', requireAuth, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { application, error } = normalizeJobApplication(req.body);
  if (error) return sendError(res, error);
  const id = req.params.id.toLowerCase();
  const store = await getJobApplicationStore(id);
  if (!store) return sendError(res, 'Job not found.', 404);
  const created = await saveJobApplication(store, id, req.user, application);
  return sendSuccess(res, { alreadyApplied: !created }, created ? 'Application submitted.' : 'You already applied for this job.', created ? 201 : 200);
}));

cmsRouter.get('/jobs/:id/applications', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = req.params.id.toLowerCase();
  const store = await getJobApplicationStore(id);
  if (!store) return sendError(res, 'Job not found.', 404);
  const page = Number(req.query.page);
  return sendSuccess(res, await listJobApplications(store, id, Number.isSafeInteger(page) && page > 0 && page < 1_000_000 ? page : 1));
}));

function requirePuckEditor(req, res, next) {
  return (getBlogPagePath(res.locals.cmsPagePath) ? requireBlog : requirePageEditor)(req, res, next);
}

function pageDetails(input, prefix = LANDING_PAGE_PREFIX) {
  const slug = typeof input?.slug === 'string' ? input.slug.trim().toLowerCase() : '';
  const pageTitle = typeof input?.pageTitle === 'string' ? input.pageTitle.trim() : '';
  const path = getManagedPuckPagePath(`${prefix}${slug}`);
  const seo = normalizePageSeo({ title: input?.seoTitle, description: input?.metaDescription });
  if (!path || path !== `${prefix}${slug}` || !pageTitle || pageTitle.length > LANDING_NAME_MAX_LENGTH || !seo) return null;
  return { path, pageTitle, seoTitle: seo.title || '', metaDescription: seo.description || '' };
}

function requirePublicPuckPage(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const path = getPublicCmsPagePath(req.query.path);
  if (!path) return sendError(res, 'Puck is available for public website pages only.', 404);
  res.locals.cmsPagePath = path;
  return next();
}

function seoAccess(user, path) {
  const canEditContent = canEditDashboardPage(user, Boolean(getBlogPagePath(path)));
  const canEditPermalink = canEditContent && Boolean(getManagedPuckPagePath(path)) && !getLegacyBlogPost(path);
  return { canEditContent, canEditPermalink, canEdit: canEditContent || hasDashboardPermission(user, 'power-seo.edit') };
}

cmsRouter.get('/seo-page', requireSeo, requirePublicPuckPage, asyncHandler(async (req, res) => {
  const path = res.locals.cmsPagePath;
  const access = seoAccess(req.user, path);
  const page = await getPageSeoSettings(path);
  if (!access.canEdit && page.status !== 'published') return sendError(res, 'Page not found.', 404);
  return sendSuccess(res, { ...page, ...access });
}));

cmsRouter.put('/seo-page', requireSeo, requirePublicPuckPage, asyncHandler(async (req, res) => {
  const path = res.locals.cmsPagePath;
  const access = seoAccess(req.user, path);
  if (!access.canEdit) return sendError(res, 'You do not have permission to edit SEO settings for this page.', 403);
  const { seo, revision, slug, pageTitle } = req.body ?? {};
  if (!seo || typeof revision !== 'string') return sendError(res, 'Reload the page settings before saving.');
  if ((slug !== undefined && !access.canEditPermalink) || (pageTitle !== undefined && !access.canEditContent)) {
    return sendError(res, 'You do not have permission to change this page name or permalink.', 403);
  }
  const nextPath = slug === undefined ? path : getManagedPermalink(path, slug);
  if (!nextPath) return sendError(res, 'Use lowercase letters, numbers, and single hyphens in the URL slug.');
  if (pageTitle !== undefined && (typeof pageTitle !== 'string' || pageTitle.length > LANDING_NAME_MAX_LENGTH || (getManagedPuckPagePath(path) && !pageTitle.trim()))) {
    return sendError(res, 'Enter a valid page name.');
  }
  const normalized = normalizePageSeo(seo);
  if (!normalized) return sendError(res, 'Check the SEO fields, URLs, and structured data.');
  const page = await savePageSeoSettings(path, normalized, revision, { nextPath, pageTitle: pageTitle?.trim() });
  return sendSuccess(res, { ...page, ...access }, 'SEO settings saved.');
}));

cmsRouter.get('/seo-redirects', requireSeo, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const settings = await getSeoRedirectSettings();
  return sendSuccess(res, { ...settings, canEdit: hasDashboardPermission(req.user, 'power-seo.edit') });
}));

cmsRouter.put('/seo-redirects', requireDashboardPermission('power-seo.edit'), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const rules = normalizeSeoRedirects(req.body?.rules);
  if (!rules || typeof req.body?.revision !== 'string') {
    return sendError(res, 'Use unique public page paths. Each redirect must point directly to its destination.');
  }
  if (rules.length) {
    const published = new Set((await listSitemapPages()).map(({ path }) => path));
    if (rules.some(({ to }) => to && !published.has(to))) return sendError(res, 'Redirect destinations must be published pages.');
  }
  const settings = await saveSeoRedirectSettings(rules, req.body.revision);
  return sendSuccess(res, { ...settings, canEdit: true }, 'Redirects saved.');
}));

cmsRouter.get('/puck-page', requirePublicPuckPage, (req, res, next) => (
  req.query.editor === '1' ? requirePuckEditor(req, res, next) : next()
), asyncHandler(async (req, res) => {
  const path = res.locals.cmsPagePath;
  const editor = req.query.editor === '1';
  const data = await getPuckPage(path, { editor });
  if (getManagedPuckPagePath(path) && !getLegacyBlogPost(path) && (!data || (!editor && !data.content?.length))) {
    return sendError(res, 'Page not found.', 404);
  }
  if (!data || editor) return sendSuccess(res, data);

  const publicData = { ...data };
  delete publicData.revision;
  delete publicData.publicationStatus;
  const props = data?.root?.props;
  if (props?.seo && (Object.hasOwn(props.seo, 'focusKeyphrase') || Object.hasOwn(props.seo, 'analysis'))) {
    const seo = { ...props.seo };
    delete seo.focusKeyphrase;
    delete seo.analysis;
    publicData.root = { ...data.root, props: { ...props, seo } };
  }
  return sendSuccess(res, publicData);
}));

cmsRouter.get('/puck-pages', requireDashboardPermission('pages', 'blog', 'puck-editor', 'power-seo'), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const includeDrafts = req.query.drafts === '1';
  const canAudit = hasDashboardPermission(req.user, 'power-seo');
  const canEditSeo = hasDashboardPermission(req.user, 'power-seo.edit');
  const pages = await listPuckPages({ includeDrafts, includeKeyphrases: canAudit && req.query.keyphrases === '1' });
  return sendSuccess(res, pages.filter(({ path, status }) => (
    canEditDashboardPage(req.user, Boolean(getBlogPagePath(path))) ||
    (canAudit && (!status || status === 'published' || canEditSeo))
  )));
}));

cmsRouter.get('/puck-blog-posts', asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, await listPublishedBlogPages());
}));

cmsRouter.post('/puck-pages', (req, res, next) => (
  req.body?.kind === 'blog' ? requireBlog : requirePages
)(req, res, next), asyncHandler(async (req, res) => {
  const details = pageDetails(req.body, req.body?.kind === 'blog' ? BLOG_PAGE_PREFIX : LANDING_PAGE_PREFIX);
  if (!details) return sendError(res, 'Check the page name, URL, and SEO fields.');
  return sendSuccess(res, await createManagedPuckPage(details), 'Public page draft created.', 201);
}));

cmsRouter.patch('/puck-page', requirePublicPuckPage, requirePages, asyncHandler(async (req, res) => {
  const path = res.locals.cmsPagePath;
  if (!getLandingPagePath(path)) return sendError(res, 'Page settings are available for custom public pages only.', 404);
  const details = pageDetails(req.body);
  if (!details) return sendError(res, 'Check the page name, URL, and SEO fields.');
  return sendSuccess(res, await updateLandingPage(path, details, req.body.revision), 'Page settings saved.');
}));

cmsRouter.put('/puck-page', requirePublicPuckPage, requirePuckEditor, asyncHandler(async (req, res) => {
  const path = res.locals.cmsPagePath;
  const blog = Boolean(getBlogPagePath(path));
  const { publicationMode = 'publish', publishAt, slug } = req.body ?? {};
  const nextPath = slug === undefined ? path : getManagedPermalink(path, slug);
  if (!nextPath || (getLegacyBlogPost(path) && nextPath !== path)) return sendError(res, 'Choose a valid permalink for this page.');
  if (!['publish', 'draft', 'schedule'].includes(publicationMode) || (!blog && publicationMode !== 'publish')) {
    return sendError(res, 'Choose a valid publication action.');
  }
  if (publicationMode === 'schedule') {
    const time = typeof publishAt === 'string' ? Date.parse(publishAt) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString() !== publishAt) {
      return sendError(res, 'Choose a valid publication date and time.');
    }
  }
  const data = normalizePuckContent(req.body);
  if (!data) {
    return sendError(res, 'Check the block fields and use site paths or HTTPS links. Pages support up to 120 blocks.');
  }
  if (getManagedPuckPagePath(path) && publicationMode !== 'draft' && !data.content.length) {
    return sendError(res, `Add at least one block before publishing a ${blog ? 'blog post' : 'landing page'}.`);
  }
  if (blog && !data.root.props.pageTitle.trim()) return sendError(res, 'Enter a blog post title.');

  const saved = await publishPuckPage(path, data, req.body.revision, { publicationMode, publishAt, nextPath });
  const message = publicationMode === 'draft' ? 'Blog draft saved.' : publicationMode === 'schedule' ? 'Blog post scheduled.' : 'Page sections published.';
  return sendSuccess(res, saved, message);
}));

cmsRouter.delete('/puck-page', requirePublicPuckPage, requirePuckEditor, asyncHandler(async (req, res) => {
  const path = res.locals.cmsPagePath;
  const deleted = await deletePuckPage(path, req.query.revision);
  return sendSuccess(res, { path, deleted }, deleted ? 'Saved page content moved to the Recycle Bin.' : 'No custom sections found.');
}));

cmsRouter.get('/puck-pages/recycle-bin', requirePageEditor, asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listTrashedPuckPages());
}));

cmsRouter.post('/puck-pages/recycle-bin/:id/restore', requirePageEditor, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid page ID.');
  return sendSuccess(res, { path: await restorePuckPage(id) }, 'Page restored.');
}));

cmsRouter.delete('/puck-pages/recycle-bin/:id', requirePageEditor, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid page ID.');
  if (!await purgePuckPage(id)) return sendError(res, 'Page not found in the Recycle Bin.', 404);
  writeAdminAuditLog({
    adminUserId: req.user.id, action: 'purge_puck_page', targetType: 'puck_page_recycle_bin',
    targetKey: String(id), ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, { id }, 'Page copy permanently deleted.');
}));

cmsRouter.get(
  '/blogs',
  asyncHandler(async (_req, res) => {
    await ensureCmsTables();
    const posts = await listBlogPosts();
    return sendSuccess(res, posts, 'Loaded blog posts');
  })
);

cmsRouter.get(
  '/study-tools',
  asyncHandler(async (req, res) => {
    await ensureCmsTables();
    const items = await listStudyTools({ track: req.query.track, toolType: req.query.type });
    return sendSuccess(res, items, 'Loaded study tools');
  })
);

cmsRouter.get(
  '/videos',
  asyncHandler(async (req, res) => {
    await ensureCmsTables();
    const videos = await listStrategyVideos(req.query.track);
    return sendSuccess(res, videos, 'Loaded strategy videos');
  })
);

cmsRouter.post(
  '/study-tools',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    if (!req.body?.title) {
      return sendError(res, 'title is required.', 400);
    }
    await ensureCmsTables();
    const saved = await upsertStudyToolItem(req.body);
    return sendSuccess(res, saved, 'Saved study tool item', 201);
  })
);

export default cmsRouter;
