import { Router } from 'express';
import { asyncHandler, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import {
  ensureStatsTables,
  getRealtimePortalAnalytics,
  getUserDashboardStats,
  recordDailyProgress,
} from './analytics.model.js';

const analyticsRouter = Router();

analyticsRouter.get(
  '/realtime',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const summary = await getRealtimePortalAnalytics(req.user.id, {
      track: req.query.track,
      timeframe: req.query.timeframe,
      questionFilter: req.query.questionFilter,
      homeTimeframe: req.query.homeTimeframe,
      todayDate: req.query.today,
      tzOffsetMin: req.query.tzOffsetMin,
    });
    return sendSuccess(res, summary, 'Loaded real-time portal analytics');
  })
);

analyticsRouter.get(
  '/dashboard',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureStatsTables();
    const summary = await getUserDashboardStats(req.user.id, req.query.track);
    return sendSuccess(res, summary, 'Loaded dashboard progress analytics');
  })
);

analyticsRouter.post(
  '/record',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureStatsTables();
    const saved = await recordDailyProgress(req.user.id, req.body || {});
    return sendSuccess(res, saved, 'Recorded analytics progress', 201);
  })
);

export default analyticsRouter;
