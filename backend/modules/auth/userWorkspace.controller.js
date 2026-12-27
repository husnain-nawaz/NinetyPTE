import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { streamVoiceStorageFile } from '../media/media.controller.js';
import { findDirectoryAccount, parseDirectoryAccountId } from './auth.model.js';
import { getAccountPlan } from './userDirectoryData.js';
import { hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { getRecoverableLearningResetId } from '../learning-data/learningDataReset.js';
import { getLearningAccessBlock } from '../learning-data/learningDataAccess.js';
import { getPaidLearningRetention } from '../learning-data/paidLearningRetention.js';
import {
  canReadWorkspaceCollection, canReadWorkspaceContent, changeWorkspaceTicket, getWorkspaceOverview, getWorkspaceRecordingKey, listWorkspaceRecords,
  readWorkspaceRecord, workspaceCollection, isLearningWorkspaceCollection,
} from './userWorkspace.model.js';

const withAccount = (read) => asyncHandler(async (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const id = parseDirectoryAccountId(req.params.userId);
  if (!id) return sendError(res, 'Invalid user ID.');
  const account = await findDirectoryAccount(id, req.user.role === 'superadmin');
  if (!account) return sendError(res, 'User account not found.', 404);
  const learningBlock = await getLearningAccessBlock(id);
  if (learningBlock === 'profile') return sendError(res, 'This profile is available through Recovery while it is closed.', 404);
  res.locals.learningTransition = learningBlock === 'learning';
  return read(account, req, res, next);
});

async function recoveryScope(req, account, collection) {
  if (req.query.recovery !== '1') return null;
  if (!isLearningWorkspaceCollection(collection) || !hasDashboardPermission(req.user, 'users.learning-recovery')) {
    throw Object.assign(new Error('You do not have access to reset history.'), { statusCode: 403 });
  }
  const resetId = await getRecoverableLearningResetId(account.id);
  if (!resetId) throw Object.assign(new Error('This recovery window is closed.'), { statusCode: 404 });
  const retainUntil = await getPaidLearningRetention(account.id);
  return { resetId, retainUntil: retainUntil ? new Date(retainUntil) : null };
}

export const readWorkspaceOverview = withAccount(async (account, { user }, res) =>
  sendSuccess(res, await getWorkspaceOverview(account, user, res.locals.learningTransition)));

export const readWorkspaceSubscriptionAccess = withAccount(async (account, _req, res) =>
  sendSuccess(res, await getAccountPlan(account.id)));

export const readWorkspaceCollection = withAccount(async (account, req, res) => {
  const collection = workspaceCollection(req.params.collection);
  if (!collection) return sendError(res, 'History section not found.', 404);
  const recovery = await recoveryScope(req, account, collection);
  if (!recovery && !canReadWorkspaceCollection(req.user, collection)) return sendError(res, 'You do not have access to this history.', 403);
  if (!recovery && res.locals.learningTransition && isLearningWorkspaceCollection(collection)) {
    return sendError(res, 'Learning history is being updated. Please try again shortly.', 409);
  }
  if (!req.params.recordId) return sendSuccess(res, await listWorkspaceRecords(collection, account, req.query, recovery));
  const id = parseDirectoryAccountId(req.params.recordId);
  if (!id) return sendError(res, 'Invalid record ID.');
  const record = await readWorkspaceRecord(collection, account, id, Boolean(recovery) || canReadWorkspaceContent(req.user, collection), recovery);
  return record ? sendSuccess(res, record) : sendError(res, 'Record not found for this account.', 404);
});

export const updateWorkspaceTicket = withAccount(async (account, req, res) => {
  if (account.moderation?.deletedAt) return sendError(res, 'Reinstate the account before changing its tickets.', 409);
  const ticketId = parseDirectoryAccountId(req.params.recordId);
  if (!ticketId) return sendError(res, 'Invalid ticket ID.');
  const result = await changeWorkspaceTicket(account.id, ticketId, req.user.id, req.body || {});
  if (result === 'missing') return sendError(res, 'Ticket not found for this account.', 404);
  if (result === 'conflict') return sendError(res, 'The ticket status changed. Reload the ticket and try again.', 409);
  if (result === 'invalid') return sendError(res, 'Choose a different ticket status.');
  return sendSuccess(res, { id: ticketId, status: req.body.status }, 'Ticket status updated.');
});

export const streamWorkspaceRecording = withAccount(async (account, req, res, next) => {
  const id = parseDirectoryAccountId(req.params.recordId);
  if (!id) return sendError(res, 'Invalid evaluation ID.');
  const recovery = await recoveryScope(req, account, workspaceCollection('evaluations'));
  if (!recovery && !hasDashboardPermission(req.user, 'users.learning-content')) return sendError(res, 'You do not have access to this recording.', 403);
  if (!recovery && res.locals.learningTransition) return sendError(res, 'Recording not found for this account.', 404);
  const key = await getWorkspaceRecordingKey(account.id, id, recovery);
  if (!key) return sendError(res, 'Recording not found for this account.', 404);
  req.params.assetKey = key;
  res.locals.workspaceRecordingOwner = account.id;
  res.locals.workspaceRecordingRecovery = recovery;
  return streamVoiceStorageFile(req, res, next);
});
