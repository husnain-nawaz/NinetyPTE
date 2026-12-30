import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireStudentPortal, requireDashboardPermission } from '../auth/auth.middleware.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { registerCommunityReplyRoutes } from '../practice/communityReplies.routes.js';
import { isVisibleCommunityScore } from './aiEvaluation.model.js';
import {
  createDirectEvaluation,
  evaluatePracticeAttempt,
  evaluateWordPronunciation,
  generatePracticeSampleResponse,
  getScoringEngineStatus,
  getUserEvaluations,
  getCommunityScores,
  runQuickAudioCheck,
  updateCommunityScoreSharing,
  updateAiEngineConfig,
} from './aiEvaluation.controller.js';

const aiEvaluationRouter = Router();
const sampleResponseLimit = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  message: { success: false, message: 'Too many sample response requests. Please try again in a minute.' },
});

const quickDiagnosticLimit = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  message: { success: false, message: 'Too many quick audio checks right now. Please wait a few seconds.' },
});

aiEvaluationRouter.get('/', requireStudentPortal, requireLiveLearning, getUserEvaluations);
aiEvaluationRouter.get('/community', requireStudentPortal, getCommunityScores);
registerCommunityReplyRoutes(aiEvaluationRouter, {
  path: '/community/:id/replies', type: 'score', findTopic: (_req, id, blocked) => isVisibleCommunityScore(id, blocked),
});
aiEvaluationRouter.put('/:id/community', requireStudentPortal, requireLiveLearning, updateCommunityScoreSharing);
aiEvaluationRouter.get('/status', requireDashboardPermission('ai-scoring'), getScoringEngineStatus);
aiEvaluationRouter.put('/config', requireDashboardPermission('ai-scoring'), updateAiEngineConfig);
aiEvaluationRouter.post('/score', requireStudentPortal, requireLiveLearning, evaluatePracticeAttempt);
aiEvaluationRouter.post('/sample-response', requireStudentPortal, requireLiveLearning, sampleResponseLimit, generatePracticeSampleResponse);
aiEvaluationRouter.post('/word-detail', requireStudentPortal, evaluateWordPronunciation);
aiEvaluationRouter.post('/quick-check', requireStudentPortal, quickDiagnosticLimit, runQuickAudioCheck);
aiEvaluationRouter.post('/', requireStudentPortal, requireLiveLearning, createDirectEvaluation);

export default aiEvaluationRouter;
