import { Router } from 'express';
import { requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  createDirectEvaluation,
  evaluatePracticeAttempt,
  evaluateWordPronunciation,
  getScoringEngineStatus,
  getUserEvaluations,
  getCommunityRecordings,
  updateCommunityRecording,
  updateAiEngineConfig,
} from './aiEvaluation.controller.js';

const aiEvaluationRouter = Router();

aiEvaluationRouter.get('/', requireAuth, getUserEvaluations);
aiEvaluationRouter.get('/community', requireAuth, getCommunityRecordings);
aiEvaluationRouter.put('/:id/community', requireAuth, updateCommunityRecording);
aiEvaluationRouter.get('/status', requireAuth, getScoringEngineStatus);
aiEvaluationRouter.put('/config', requireSuperAdmin, updateAiEngineConfig);
aiEvaluationRouter.post('/score', requireAuth, evaluatePracticeAttempt);
aiEvaluationRouter.post('/word-detail', requireAuth, evaluateWordPronunciation);
aiEvaluationRouter.post('/', requireAuth, createDirectEvaluation);

export default aiEvaluationRouter;
