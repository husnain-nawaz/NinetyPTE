import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import {
  getLearningResetStatus, getStudentLearningHistory, requestLearningReset, restoreLearningReset,
} from './learningDataReset.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const requireRecovery = requireDashboardPermission('users.learning-recovery');
const isResetId = value => /^\d{1,20}$/.test(value);

router.get('/reset', requireStudentPortal, asyncHandler(async (req, res) =>
  sendSuccess(res, await getStudentLearningHistory(req.user.id))));

router.post('/reset', requireStudentPortal, asyncHandler(async (req, res) => {
  if (req.body?.confirmation !== 'RESET') return sendError(res, 'Type RESET to confirm.');
  await requestLearningReset(req.user.id);
  return sendSuccess(res, await getStudentLearningHistory(req.user.id));
}));

router.param('userId', (req, res, next, value) => {
  if (!/^\d{1,10}$/.test(value) || Number(value) < 1 || Number(value) > 0xffffffff) return sendError(res, 'Invalid student account.');
  req.learningUserId = Number(value);
  return next();
});

router.get('/users/:userId/reset', requireRecovery, asyncHandler(async (req, res) =>
  sendSuccess(res, await getLearningResetStatus(req.learningUserId))));

router.post('/users/:userId/reset/:resetId/restore', requireRecovery, asyncHandler(async (req, res) => {
  const caseId = readCommerceRecordId(req.body?.supportCaseId);
  if (!isResetId(req.params.resetId) || req.body?.confirmation !== 'RESTORE') return sendError(res, 'Confirm this reset restoration.');
  if (!caseId) return sendError(res, 'Enter the ApexPanel support case number.');
  return sendSuccess(res, await restoreLearningReset(req.learningUserId, req.user.id, req.params.resetId, caseId));
}));

export default router;
