import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { findLearningRecoveryTicket } from './learningRecoveryTickets.js';
import {
  getLearningRecoveryDetails, getStudentLearningHistory, requestLearningRecovery, requestLearningReset, restoreLearningReset,
} from './learningDataReset.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const requireRecovery = requireDashboardPermission('users.learning-recovery');
const isResetId = value => /^\d{1,20}$/.test(value);

async function studentResetDetails(userId) {
  const status = await getStudentLearningHistory(userId);
  if (!status.reset) return status;
  const ticket = await findLearningRecoveryTicket(userId, status.reset.id).catch(() => null);
  return { ...status, ticket };
}

router.get('/reset', requireStudentPortal, asyncHandler(async (req, res) =>
  sendSuccess(res, await studentResetDetails(req.user.id))));

router.post('/reset', requireStudentPortal, asyncHandler(async (req, res) => {
  if (req.body?.confirmation !== 'RESET') return sendError(res, 'Type RESET to confirm.');
  await requestLearningReset(req.user.id);
  return sendSuccess(res, await studentResetDetails(req.user.id));
}));

router.post('/reset/:resetId/recovery-request', requireStudentPortal, asyncHandler(async (req, res) => {
  if (!isResetId(req.params.resetId)) return sendError(res, 'Invalid reset reference.');
  return sendSuccess(res, await requestLearningRecovery(req.user.id, req.params.resetId));
}));

router.param('userId', (req, res, next, value) => {
  if (!/^\d{1,10}$/.test(value) || Number(value) < 1 || Number(value) > 0xffffffff) return sendError(res, 'Invalid student account.');
  req.learningUserId = Number(value);
  return next();
});

router.get('/users/:userId/reset', requireRecovery, asyncHandler(async (req, res) =>
  sendSuccess(res, await getLearningRecoveryDetails(req.learningUserId))));

router.post('/users/:userId/reset/:resetId/restore', requireRecovery, asyncHandler(async (req, res) => {
  const reference = req.body?.tawkReference ?? '';
  if (!isResetId(req.params.resetId) || req.body?.confirmation !== 'RESTORE') return sendError(res, 'Confirm this reset restoration.');
  if (typeof reference !== 'string' || reference.length > 120 || /[\r\n]/.test(reference)) return sendError(res, 'Enter a valid Tawk conversation reference.');
  return sendSuccess(res, await restoreLearningReset(req.learningUserId, req.user.id, req.params.resetId, reference.trim()));
}));

export default router;
