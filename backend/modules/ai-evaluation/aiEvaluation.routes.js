import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  createDirectEvaluation,
  evaluatePracticeAttempt,
  evaluateWordPronunciation,
  generatePracticeSampleResponse,
  getScoringEngineStatus,
  getUserEvaluations,
  getCommunityRecordings,
  updateCommunityRecording,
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

aiEvaluationRouter.get('/', requireAuth, getUserEvaluations);
aiEvaluationRouter.get('/community', requireAuth, getCommunityRecordings);
aiEvaluationRouter.put('/:id/community', requireAuth, updateCommunityRecording);
aiEvaluationRouter.get('/status', requireAuth, getScoringEngineStatus);
aiEvaluationRouter.put('/config', requireSuperAdmin, updateAiEngineConfig);
aiEvaluationRouter.post('/score', requireAuth, evaluatePracticeAttempt);
aiEvaluationRouter.post('/sample-response', requireAuth, sampleResponseLimit, generatePracticeSampleResponse);
aiEvaluationRouter.post('/word-detail', requireAuth, evaluateWordPronunciation);
aiEvaluationRouter.post('/', requireAuth, createDirectEvaluation);

export default aiEvaluationRouter;
