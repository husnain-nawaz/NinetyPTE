import { sendError, sendSuccess, asyncHandler } from '../../shared/apiResponse.js';
import { communityPageInput } from '../../shared/communityPages.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { listBlockedLearningOwners, requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { createCommunityReply, deleteCommunityReply, listCommunityReplies } from './communityReplies.model.js';

export function registerCommunityReplyRoutes(router, { path, type, findTopic }) {
  const thread = (handler) => asyncHandler(async (req, res) => {
    const id = readCommerceRecordId(req.params.id);
    if (!id) return sendError(res, 'Invalid discussion.');
    res.set('Cache-Control', 'private, no-store');
    const blocked = await listBlockedLearningOwners();
    if (!await findTopic(req, id, blocked)) return sendError(res, 'Discussion not found.', 404);
    return handler(req, res, id, blocked);
  });

  router.get(path, requireStudentPortal, thread(async (req, res, id, blocked) => {
    const page = communityPageInput(req.query);
    if (!page) return sendError(res, 'Choose a valid reply page.');
    return sendSuccess(res, await listCommunityReplies(type, id, blocked, page));
  }));

  router.post(path, requireStudentPortal, requireLiveLearning, thread(async (req, res, id, blocked) => {
    const { answerText, replyToId: target } = req.body || {};
    const text = typeof answerText === 'string' ? answerText.trim() : '';
    const replyToId = target == null ? null : readCommerceRecordId(target);
    if (!text || text.length > 5000 || (target != null && !replyToId)) return sendError(res, 'Enter a valid reply.');
    const reply = await saveLearningChange(req.user.id, req.learningStartedAt,
      () => createCommunityReply(req.user, type, id, blocked, { text, replyToId }));
    return reply ? sendSuccess(res, reply, 'Posted reply', 201) : sendError(res, 'The comment is no longer available.', 404);
  }));

  router.delete(`${path}/:replyId`, requireStudentPortal, requireLiveLearning, thread(async (req, res, id) => {
    const replyId = readCommerceRecordId(req.params.replyId);
    if (!replyId) return sendError(res, 'Invalid reply.');
    const deleted = await saveLearningChange(req.user.id, req.learningStartedAt, () => deleteCommunityReply(req.user.id, type, id, replyId));
    return deleted ? sendSuccess(res, { deleted: true }) : sendError(res, 'Reply not found.', 404);
  }));
}
