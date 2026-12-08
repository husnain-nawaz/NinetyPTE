import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { getCmsPagePath, getLandingPagePath, getPublicCmsPagePath } from '../../shared/cmsPages.js';
import { getDashboardPagePath } from '../../shared/dashboardPages.js';
import { normalizePuckContent } from '../../shared/puckContent.js';
import { requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  deletePuckPage,
  ensureCmsTables,
  getPuckPage,
  listBlogPosts,
  listPuckPages,
  listStrategyVideos,
  listStudyTools,
  publishPuckPage,
  upsertStudyToolItem,
} from './cms.model.js';

const cmsRouter = Router();

cmsRouter.get('/puck-page', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const path = getCmsPagePath(req.query.path);
  if (!path) return sendError(res, 'Page not found.', 404);
  res.locals.cmsPagePath = path;
  if (req.query.editor === '1') return requireSuperAdmin(req, res, next);
  return getDashboardPagePath(path) ? requireAuth(req, res, next) : next();
}, asyncHandler(async (req, res) => {
  const path = res.locals.cmsPagePath;
  const data = await getPuckPage(path);
  if (getLandingPagePath(path) && !data?.content?.length) return sendError(res, 'Page not found.', 404);
  const props = data?.root?.props;
  if (props?.seo && !getPublicCmsPagePath(path)) {
    const pageProps = { ...props };
    delete pageProps.seo;
    return sendSuccess(res, { ...data, root: { ...data.root, props: pageProps } });
  }
  if (req.query.editor !== '1' && props?.seo && Object.hasOwn(props.seo, 'focusKeyphrase')) {
    const seo = { ...props.seo };
    delete seo.focusKeyphrase;
    return sendSuccess(res, { ...data, root: { ...data.root, props: { ...props, seo } } });
  }
  return sendSuccess(res, data);
}));

cmsRouter.get('/puck-pages', requireSuperAdmin, asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, await listPuckPages());
}));

cmsRouter.put('/puck-page', requireSuperAdmin, asyncHandler(async (req, res) => {
  const path = getCmsPagePath(req.query.path);
  if (!path) return sendError(res, 'Page not found.', 404);

  const data = normalizePuckContent(req.body);
  if (!data) {
    return sendError(res, 'Check the block fields and use site paths or HTTPS links. Pages support up to 120 blocks.');
  }
  if (data.root.props.seo && !getPublicCmsPagePath(path)) {
    return sendError(res, 'SEO settings are available for public website pages only.');
  }
  if (getLandingPagePath(path) && !data.content.length) {
    return sendError(res, 'Add at least one block before publishing a landing page.');
  }

  await publishPuckPage(path, data);
  return sendSuccess(res, data, 'Page sections published.');
}));

cmsRouter.delete('/puck-page', requireSuperAdmin, asyncHandler(async (req, res) => {
  const path = getCmsPagePath(req.query.path);
  if (!path) return sendError(res, 'Page not found.', 404);

  const deleted = await deletePuckPage(path);
  return sendSuccess(res, { path, deleted }, deleted ? 'Published page sections cleared.' : 'No custom sections found.');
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
