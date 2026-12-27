import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../shared/learningRetention.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import {
  getLearningResetStatus, getStudentLearningHistory, requestLearningReset, restoreLearningReset,
} from './learningDataReset.js';
import {
  declineLearningRecovery, getLearningRecoveryDetails, listLearningRecoveryQueue, readLearningRecoveryReferral,
} from './learningRecoveryQueue.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const requireRecovery = requireDashboardPermission('users.learning-recovery');
const isResetId = value => /^\d{1,20}$/.test(value);

function auditRecovery(req, userId, resetId, action) {
  return writeAdminAuditLog({
    adminUserId: req.user.id, action, targetType: 'users', targetKey: String(userId),
    details: { resetId }, ipAddress: req.ip,
  }).catch(error => console.error('[Learning recovery audit]', resetId, error.code || error.message));
}

router.get('/recovery', requireRecovery, asyncHandler(async (req, res) => {
  const page = readCommerceRecordId(req.query.page ?? 1);
  const pageSize = readCommerceRecordId(req.query.pageSize ?? 20);
  if (!page || ![10, 20, 50].includes(pageSize)) return sendError(res, 'Choose a valid page.');
  return sendSuccess(res, await listLearningRecoveryQueue(req.query.view ?? 'active', page, pageSize));
}));

router.get('/recovery/:resetId', requireRecovery, asyncHandler(async (req, res) => {
  const page = readCommerceRecordId(req.query.subscriptionPage ?? 1);
  if (!page || !isResetId(req.params.resetId)) return sendError(res, 'Choose a valid recovery referral and page.');
  return sendSuccess(res, await getLearningRecoveryDetails(req.params.resetId, page));
}));

router.post('/recovery/:resetId/restore', requireRecovery, asyncHandler(async (req, res) => {
  const { resetId } = req.params;
  if (!isResetId(resetId) || req.body?.confirmation !== 'RESTORE') return sendError(res, 'Confirm this history restoration.');
  const referral = await readLearningRecoveryReferral(resetId);
  if (!referral.canReview || !referral.caseMatches || referral.accountDeletedAt) {
    return sendError(res, 'This referral is no longer eligible for recovery. Review the account and Support case.', 409);
  }
  await restoreLearningReset(referral.userId, req.user.id, resetId, referral.caseId, { referred: true });
  await auditRecovery(req, referral.userId, resetId, 'restore_learning_history');
  return sendSuccess(res, { resetId }, 'Learning history restored.');
}));

router.post('/recovery/:resetId/decline', requireRecovery, asyncHandler(async (req, res) => {
  const { resetId } = req.params;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!isResetId(resetId) || req.body?.confirmation !== 'DECLINE' || !reason || reason.length > LEARNING_RECOVERY_REASON_LIMIT) {
    return sendError(res, 'Confirm the decline and enter a recovery decision reason.');
  }
  const referral = await readLearningRecoveryReferral(resetId);
  await declineLearningRecovery(resetId, req.user.id, reason);
  await auditRecovery(req, referral.userId, resetId, 'decline_learning_history_recovery');
  return sendSuccess(res, { resetId }, 'Recovery referral declined.');
}));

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
  sendSuccess(res, await getLearningResetStatus(req.learningUserId, { staff: true }))));

router.post('/users/:userId/reset/:resetId/restore', requireRecovery, asyncHandler(async (req, res) => {
  const caseId = readCommerceRecordId(req.body?.supportCaseId);
  if (!isResetId(req.params.resetId) || req.body?.confirmation !== 'RESTORE') return sendError(res, 'Confirm this reset restoration.');
  if (!caseId) return sendError(res, 'Enter the ApexPanel support case number.');
  const { learningUserId, params: { resetId }, user } = req;
  const status = await restoreLearningReset(learningUserId, user.id, resetId, caseId);
  await auditRecovery(req, learningUserId, resetId, 'restore_learning_history');
  return sendSuccess(res, status);
}));

export default router;
