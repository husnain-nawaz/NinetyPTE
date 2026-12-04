import { Router } from 'express';
import { requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  createDirectEvaluation,
  evaluatePracticeAttempt,
  evaluateWordPronunciation,
  getScoringEngineStatus,
  getUserEvaluations,
  updateAiEngineConfig,
} from './aiEvaluation.controller.js';

const aiEvaluationRouter = Router();

aiEvaluationRouter.get('/', requireAuth, getUserEvaluations);
aiEvaluationRouter.get('/status', requireAuth, getScoringEngineStatus);
aiEvaluationRouter.put('/config', requireSuperAdmin, updateAiEngineConfig);
aiEvaluationRouter.post('/score', requireAuth, evaluatePracticeAttempt);
aiEvaluationRouter.post('/word-detail', requireAuth, evaluateWordPronunciation);
aiEvaluationRouter.post('/', requireAuth, createDirectEvaluation);

export default aiEvaluationRouter;
