import { Router } from 'express';
import { asyncHandler, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import {
  ensureStatsTables,
  getUserDashboardStats,
  recordDailyProgress,
} from './analytics.model.js';
import { getRealtimePortalAnalytics, getSitePracticeActivity } from './performance/realtime.model.js';

const analyticsRouter = Router();

analyticsRouter.get(
  '/realtime',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const summary = await getRealtimePortalAnalytics(req.user.id, {
      track: req.query.track,
      timeframe: req.query.timeframe,
      questionFilter: req.query.questionFilter,
      homeTimeframe: req.query.homeTimeframe,
      tzOffsetMin: req.query.tzOffsetMin,
    });
    return sendSuccess(res, summary, 'Loaded real-time portal analytics');
  })
);

analyticsRouter.get('/practice-activity', requireStudentPortal, asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return sendSuccess(res, await getSitePracticeActivity(req.query.track));
}));

analyticsRouter.get(
  '/dashboard',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    await ensureStatsTables();
    const summary = await getUserDashboardStats(req.user.id, req.query.track);
    return sendSuccess(res, summary, 'Loaded dashboard progress analytics');
  })
);

analyticsRouter.post(
  '/record',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    await ensureStatsTables();
    const saved = await saveLearningChange(req.user.id, req.learningStartedAt, () => recordDailyProgress(req.user.id, req.body || {}));
    return sendSuccess(res, saved, 'Recorded analytics progress', 201);
  })
);

export default analyticsRouter;
