import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth, requireDashboardPermission } from '../auth/auth.middleware.js';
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

aiEvaluationRouter.get('/', requireAuth, getUserEvaluations);
aiEvaluationRouter.get('/community', requireAuth, getCommunityScores);
aiEvaluationRouter.put('/:id/community', requireAuth, updateCommunityScoreSharing);
aiEvaluationRouter.get('/status', requireAuth, getScoringEngineStatus);
aiEvaluationRouter.put('/config', requireDashboardPermission('ai-scoring'), updateAiEngineConfig);
aiEvaluationRouter.post('/score', requireAuth, evaluatePracticeAttempt);
aiEvaluationRouter.post('/sample-response', requireAuth, sampleResponseLimit, generatePracticeSampleResponse);
aiEvaluationRouter.post('/word-detail', requireAuth, evaluateWordPronunciation);
aiEvaluationRouter.post('/quick-check', requireAuth, quickDiagnosticLimit, runQuickAudioCheck);
aiEvaluationRouter.post('/', requireAuth, createDirectEvaluation);

export default aiEvaluationRouter;
