import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { getPublicPagePath } from '../../shared/publicPages.js';
import { normalizePuckContent } from '../../shared/puckContent.js';
import { requireSuperAdmin } from '../auth/auth.middleware.js';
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

cmsRouter.get('/puck-page', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const path = getPublicPagePath(req.query.path);
  if (!path) return sendError(res, 'Page not found.', 404);

  return sendSuccess(res, await getPuckPage(path));
}));

cmsRouter.get('/puck-pages', requireSuperAdmin, asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, await listPuckPages());
}));

cmsRouter.put('/puck-page', requireSuperAdmin, asyncHandler(async (req, res) => {
  const path = getPublicPagePath(req.query.path);
  if (!path) return sendError(res, 'Page not found.', 404);

  const data = normalizePuckContent(req.body);
  if (!data) {
    return sendError(res, 'Check the block fields and use site paths or HTTPS links. Pages support up to 120 blocks.');
  }

  await publishPuckPage(path, data);
  return sendSuccess(res, data, 'Page sections published.');
}));

cmsRouter.delete('/puck-page', requireSuperAdmin, asyncHandler(async (req, res) => {
  const path = getPublicPagePath(req.query.path);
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
