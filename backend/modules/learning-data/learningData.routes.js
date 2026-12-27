import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { getLearningResetStatus, requestLearningReset, restoreLearningReset } from './learningDataReset.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/reset', requireStudentPortal, asyncHandler(async (req, res) =>
  sendSuccess(res, await getLearningResetStatus(req.user.id))));

router.post('/reset', requireStudentPortal, asyncHandler(async (req, res) => {
  if (req.body?.confirmation !== 'RESET') return sendError(res, 'Type RESET to confirm.');
  return sendSuccess(res, await requestLearningReset(req.user.id));
}));

router.param('userId', (req, res, next, value) => {
  if (!/^\d{1,10}$/.test(value) || Number(value) < 1 || Number(value) > 0xffffffff) return sendError(res, 'Invalid student account.');
  req.learningUserId = Number(value);
  return next();
});

router.get('/users/:userId/reset', requireSuperAdmin, asyncHandler(async (req, res) =>
  sendSuccess(res, await getLearningResetStatus(req.learningUserId))));

router.post('/users/:userId/reset/:resetId/restore', requireSuperAdmin, asyncHandler(async (req, res) => {
  if (!/^\d{1,20}$/.test(req.params.resetId) || req.body?.confirmation !== 'RESTORE') return sendError(res, 'Confirm this reset restoration.');
  return sendSuccess(res, await restoreLearningReset(req.learningUserId, req.user.id, req.params.resetId));
}));

export default router;
