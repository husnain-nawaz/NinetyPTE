import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { DASHBOARD_TARGETS } from '../../shared/dashboardPreferences.js';
import { isDashboardSubscriptionActive } from '../../shared/dashboardSubscription.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { getDashboardMembership } from '../billing/billing.model.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import {
  ensureStatsTables,
  getUserDashboardStats,
  recordDailyProgress,
} from './analytics.model.js';
import { getRealtimePortalAnalytics, getSitePracticeActivity } from './performance/realtime.model.js';
import { readDashboardPreferences, updateDashboardPreferences } from './dashboardPreferences.model.js';
import { readDailyStudyPlans } from './dashboardStudyPlans.model.js';

const analyticsRouter = Router();

analyticsRouter.get(
  '/realtime',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const includeDailyPractice = req.query.dailyPractice === '1';
    const { studyAnalytics, ...summary } = await getRealtimePortalAnalytics(req.user.id, {
      track: req.query.track,
      timeframe: req.query.timeframe,
      questionFilter: req.query.questionFilter,
      homeTimeframe: req.query.homeTimeframe,
      includeDailyPractice,
      tzOffsetMin: req.query.tzOffsetMin,
    });
    if (includeDailyPractice) {
      try {
        const { staffAccess, subscription } = await getDashboardMembership(req.user);
        if (staffAccess || isDashboardSubscriptionActive(subscription)) {
          summary.studyPlans = await readDailyStudyPlans(req.user.id, { ...summary, analytics: studyAnalytics }, req.learningStartedAt);
        }
      } catch (error) {
        console.warn('[NinetyPTE analytics] Daily study plans unavailable.', error.code ?? error.statusCode ?? error.name);
        summary.studyPlans = null;
      }
    }
    return sendSuccess(res, summary, 'Loaded real-time portal analytics');
  })
);

analyticsRouter.get('/home-preferences', requireStudentPortal, asyncHandler(async (req, res) => {
  const track = req.query.track;
  if (!['academic', 'core'].includes(track)) return sendError(res, 'Choose a valid exam track.', 400);
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await readDashboardPreferences(req.user.id, track));
}));

analyticsRouter.patch('/home-preferences', requireStudentPortal, asyncHandler(async (req, res) => {
  const { track, targetId, examDate } = req.body || {};
  if (!['academic', 'core'].includes(track)) return sendError(res, 'Choose a valid exam track.', 400);
  const changes = {};
  if (targetId !== undefined) {
    if (!DASHBOARD_TARGETS[track].some(({ id }) => id === targetId)) return sendError(res, 'Choose a valid score target.', 400);
    changes.targetId = targetId;
  }
  if (examDate !== undefined) {
    const parsed = typeof examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(examDate) && new Date(`${examDate}T00:00:00Z`);
    if (examDate !== '' && (!parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== examDate)) {
      return sendError(res, 'Choose a valid exam date.', 400);
    }
    changes.examDate = examDate;
  }
  if (!Object.keys(changes).length) return sendError(res, 'Choose a preference to save.', 400);
  return sendSuccess(res, await updateDashboardPreferences(req.user.id, track, changes));
}));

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
