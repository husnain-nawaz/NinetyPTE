import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../shared/learningRetention.js';
import { SUPPORT_CASE_STATUSES, SUPPORT_LIMITS } from '../../shared/supportWorkspace.js';
import { requireAuth, requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { AUTH_COOKIE_NAME } from '../auth/auth.service.js';
import { withDashboardPermissions } from '../roles/roles.model.js';
import {
  getRecoveryMockRecording, getRecoveryWorkspaceCounts, getWorkspaceRecordingKey, listWorkspaceRecords,
  readWorkspaceRecord, recoveryWorkspaceCollection, workspaceCollection,
} from '../auth/userWorkspace.model.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { sendBufferWithRange, streamVoiceStorageFile } from '../media/media.controller.js';
import { changeRecoveryCaseStatus } from '../support/support.model.js';
import {
  getLearningResetStatus, getStudentLearningHistory, requestLearningReset, requestProfileDeletion, restoreLearningReset,
} from './learningDataReset.js';
import {
  declineLearningRecovery, getLearningRecoveryDetails, getRecoveryArchiveScope, getRecoveryCaseActivity,
  getRecoveryDecisions, getRecoveryResetHistory, listLearningRecoveryQueue,
  readLearningRecoveryReferral, reopenLearningRecovery,
} from './learningRecoveryQueue.js';
import { getRecoveryUserTimeline, listRecoveryUsers } from './recoveryUserActivity.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const requireRecovery = requireDashboardPermission('users.learning-recovery');
const isResetId = value => /^\d{1,20}$/.test(value);
router.param('resetId', (req, res, next, value) =>
  isResetId(value) ? next() : sendError(res, 'Choose a valid recovery referral.'));

function auditRecovery(req, userId, resetId, action) {
  return writeAdminAuditLog({
    adminUserId: req.user.id, action, targetType: 'users', targetKey: String(userId),
    details: { resetId }, ipAddress: req.ip,
  }).catch(error => console.error('[Learning recovery audit]', resetId, error.code || error.message));
}

const decisionReason = body => typeof body?.reason === 'string' ? body.reason.trim() : '';

function recoveryList(read) {
  return asyncHandler(async (req, res) => {
    const page = readCommerceRecordId(req.query.page ?? 1);
    const pageSize = readCommerceRecordId(req.query.pageSize ?? 20);
    if (!page || ![10, 20, 50].includes(pageSize)) return sendError(res, 'Choose a valid page.');
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
    const { dateFrom, dateThrough, sort, kind } = req.query;
    return sendSuccess(res, await read(req.query, page, pageSize, { search, dateFrom, dateThrough, sort, kind }));
  });
}

router.get('/recovery', requireRecovery, recoveryList((query, page, pageSize, filters) =>
  listLearningRecoveryQueue(query.view ?? 'active', page, pageSize, { ...filters, soon: query.soon === '1' })));
router.get('/recovery/users', requireRecovery, recoveryList((_query, page, pageSize, filters) =>
  listRecoveryUsers(page, pageSize, filters)));
router.get('/recovery/users/:resetId/timeline', requireRecovery, asyncHandler(async (req, res) => {
  const page = readCommerceRecordId(req.query.page ?? 1);
  const pageSize = readCommerceRecordId(req.query.pageSize ?? 10);
  if (!page || ![10, 20, 50].includes(pageSize)) return sendError(res, 'Choose a valid timeline page.');
  return sendSuccess(res, await getRecoveryUserTimeline(req.params.resetId, page, pageSize));
}));

router.get('/recovery/:resetId', requireRecovery, asyncHandler(async (req, res) => {
  const page = readCommerceRecordId(req.query.subscriptionPage ?? 1);
  if (!page || !isResetId(req.params.resetId)) return sendError(res, 'Choose a valid recovery referral and page.');
  return sendSuccess(res, await getLearningRecoveryDetails(req.params.resetId, page));
}));

router.get('/recovery/:resetId/case-activity', requireRecovery, asyncHandler(async (req, res) => {
  const before = req.query.before === undefined ? null : readCommerceRecordId(req.query.before);
  if (req.query.before !== undefined && !before) return sendError(res, 'Choose a valid activity cursor.');
  return sendSuccess(res, await getRecoveryCaseActivity(req.params.resetId, before));
}));

router.get('/recovery/:resetId/history', requireRecovery, asyncHandler(async (req, res) => {
  const page = readCommerceRecordId(req.query.page ?? 1);
  if (!page) return sendError(res, 'Choose a valid history page.');
  return sendSuccess(res, await getRecoveryResetHistory(req.params.resetId, page));
}));

router.get('/recovery/:resetId/decisions', requireRecovery, asyncHandler(async (req, res) => {
  const page = readCommerceRecordId(req.query.page ?? 1);
  if (!page) return sendError(res, 'Choose a valid history page.');
  return sendSuccess(res, await getRecoveryDecisions(req.params.resetId, page));
}));

router.patch('/recovery/:resetId/case-status', requireRecovery, asyncHandler(async (req, res) => {
  const { status, version } = req.body ?? {};
  const reason = decisionReason(req.body);
  if (!SUPPORT_CASE_STATUSES.includes(status) || !Number.isInteger(version) || version < 0 || version > 0xffffffff ||
    !reason || reason.length > SUPPORT_LIMITS.statusReason) {
    return sendError(res, 'Choose a case status and enter the reason for the change.');
  }
  return sendSuccess(res, await changeRecoveryCaseStatus(req.user, req.params.resetId, { status, version, reason }), 'Support case status updated.');
}));

const readRecoveryPayments = asyncHandler(async (req, res) => {
  const referral = await readLearningRecoveryReferral(req.params.resetId);
  if (!referral.userId) return sendError(res, 'The profile has been permanently deleted.', 404);
  const account = { id: referral.userId };
  const collection = workspaceCollection('payments');
  if (!req.params.recordId) return sendSuccess(res, await listWorkspaceRecords(collection, account, req.query));
  const id = readCommerceRecordId(req.params.recordId);
  if (!id) return sendError(res, 'Choose a valid payment.');
  const payment = await readWorkspaceRecord(collection, account, id, false);
  return payment ? sendSuccess(res, payment) : sendError(res, 'Payment not found for this profile.', 404);
});
const requireBilling = requireDashboardPermission('users.billing');
router.get('/recovery/:resetId/payments', requireRecovery, requireBilling, readRecoveryPayments);
router.get('/recovery/:resetId/payments/:recordId', requireRecovery, requireBilling, readRecoveryPayments);

router.get('/recovery/:resetId/archive', requireRecovery, asyncHandler(async (req, res) => {
  const { account, recovery } = await getRecoveryArchiveScope(req.params.resetId);
  return sendSuccess(res, await getRecoveryWorkspaceCounts(account, recovery));
}));

const readArchiveRecords = asyncHandler(async (req, res) => {
  const collection = recoveryWorkspaceCollection(req.params.collection);
  if (!collection) return sendError(res, 'Archived collection not found.', 404);
  const { account, recovery } = await getRecoveryArchiveScope(req.params.resetId);
  if (!req.params.recordId) return sendSuccess(res, await listWorkspaceRecords(collection, account, req.query, recovery));
  const value = req.params.recordId;
  const recordId = collection.recordKey
    ? /^(academic|core):\d{1,20}:\d{4}-\d{2}-\d{2}$/.test(value) && value
    : readCommerceRecordId(value);
  if (!recordId) return sendError(res, 'Choose a valid archived record.');
  const record = await readWorkspaceRecord(collection, account, recordId, true, recovery);
  return record ? sendSuccess(res, record) : sendError(res, 'Archived record not found.', 404);
});

router.get('/recovery/:resetId/archive/:collection', requireRecovery, readArchiveRecords);
router.get('/recovery/:resetId/archive/:collection/:recordId', requireRecovery, readArchiveRecords);

const recordingMime = new Set(['audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/flac']);
router.get('/recovery/:resetId/archive/:collection/:recordId/recording', requireRecovery,
  asyncHandler(async (req, res, next) => {
    const { collection, resetId } = req.params;
    const recordId = readCommerceRecordId(req.params.recordId);
    if (!recordId || !['evaluations', 'recordings', 'mocks'].includes(collection)) return sendError(res, 'Recording not found.', 404);
    const { account, recovery } = await getRecoveryArchiveScope(resetId);
    let key;
    if (collection === 'mocks') {
      const question = readCommerceRecordId(req.query.question);
      if (!question) return sendError(res, 'Choose a question with recorded audio.');
      const audio = await getRecoveryMockRecording(account, recordId, question, recovery);
      key = audio.key;
      if (!key && typeof audio.base64 === 'string' && audio.base64.length <= 6_000_000 && /^[a-zA-Z0-9+/]+={0,2}$/.test(audio.base64)) {
        const type = typeof audio.mime === 'string' ? audio.mime.split(';', 1)[0].toLowerCase().trim() : '';
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return sendBufferWithRange(req, res, Buffer.from(audio.base64, 'base64'),
          recordingMime.has(type) ? type : 'audio/webm', 'private, no-store');
      }
    } else key = await getWorkspaceRecordingKey(account.id, recordId, recovery, collection);
    if (!key) return sendError(res, 'Recording not found.', 404);
    req.params.assetKey = key;
    res.locals.workspaceRecordingOwner = account.id;
    res.locals.workspaceRecordingRecovery = recovery;
    return streamVoiceStorageFile(req, res, next);
  }));

router.post('/recovery/:resetId/restore', requireRecovery, asyncHandler(async (req, res) => {
  const { resetId } = req.params;
  const reason = decisionReason(req.body);
  if (req.body?.confirmation !== 'RESTORE' || !reason || reason.length > LEARNING_RECOVERY_REASON_LIMIT) {
    return sendError(res, 'Confirm the restoration and enter a recovery decision reason.');
  }
  const referral = await readLearningRecoveryReferral(resetId);
  if (!referral.canReview || !referral.caseMatches || !referral.accountEligible) {
    return sendError(res, 'This referral is no longer eligible for recovery. Review the account and Support case.', 409);
  }
  await restoreLearningReset(referral.userId, req.user.id, resetId, referral.caseId, { referred: true, kind: referral.kind, reason });
  const profile = referral.kind === 'profile';
  await auditRecovery(req, referral.userId, resetId, profile ? 'restore_student_profile' : 'restore_learning_history');
  return sendSuccess(res, { resetId }, profile ? 'Profile restored.' : 'Learning history restored.');
}));

router.post('/recovery/:resetId/decline', requireRecovery, asyncHandler(async (req, res) => {
  const { resetId } = req.params;
  const reason = decisionReason(req.body);
  if (!isResetId(resetId) || req.body?.confirmation !== 'DECLINE' || !reason || reason.length > LEARNING_RECOVERY_REASON_LIMIT) {
    return sendError(res, 'Confirm the decline and enter a recovery decision reason.');
  }
  const referral = await readLearningRecoveryReferral(resetId);
  await declineLearningRecovery(resetId, req.user.id, reason);
  await auditRecovery(req, referral.userId, resetId, referral.kind === 'profile' ? 'decline_profile_recovery' : 'decline_learning_history_recovery');
  return sendSuccess(res, { resetId }, 'Recovery referral declined.');
}));

router.post('/recovery/:resetId/reopen', requireRecovery, asyncHandler(async (req, res) => {
  const { resetId } = req.params;
  const reason = decisionReason(req.body);
  if (req.body?.confirmation !== 'REOPEN' || !reason || reason.length > LEARNING_RECOVERY_REASON_LIMIT) {
    return sendError(res, 'Confirm the reopening and enter a recovery decision reason.');
  }
  const referral = await readLearningRecoveryReferral(resetId);
  await reopenLearningRecovery(resetId, req.user.id, reason);
  await auditRecovery(req, referral.userId, resetId, 'reopen_recovery_referral');
  return sendSuccess(res, { resetId }, 'Recovery referral reopened.');
}));

router.get('/reset', requireStudentPortal, asyncHandler(async (req, res) =>
  sendSuccess(res, await getStudentLearningHistory(req.user.id))));

router.post('/reset', requireStudentPortal, asyncHandler(async (req, res) => {
  if (req.body?.confirmation !== 'RESET') return sendError(res, 'Type RESET to confirm.');
  await requestLearningReset(req.user.id);
  return sendSuccess(res, await getStudentLearningHistory(req.user.id));
}));

router.post('/profile-delete', requireAuth, asyncHandler(async (req, res) => {
  if (req.body?.confirmation !== 'DELETE') return sendError(res, 'Type DELETE to confirm.');
  const user = await withDashboardPermissions(req.user);
  if (user.role !== 'student' || user.dashboardPermissions?.length) {
    return sendError(res, 'Student profile deletion is available to student accounts.', 403);
  }
  await requestProfileDeletion(user);
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  return sendSuccess(res, { reset: true }, 'Profile data removed. Sign in again with your existing credentials.');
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
  const reason = decisionReason(req.body);
  if (req.body?.confirmation !== 'RESTORE' || !reason || reason.length > LEARNING_RECOVERY_REASON_LIMIT) {
    return sendError(res, 'Confirm the restoration and enter a recovery decision reason.');
  }
  if (!caseId) return sendError(res, 'Enter the ApexPanel support case number.');
  const { learningUserId, params: { resetId }, user } = req;
  const status = await restoreLearningReset(learningUserId, user.id, resetId, caseId, { referred: true, reason });
  await auditRecovery(req, learningUserId, resetId, 'restore_learning_history');
  return sendSuccess(res, status);
}));

export default router;
