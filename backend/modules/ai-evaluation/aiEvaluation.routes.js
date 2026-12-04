import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import {
  createDirectEvaluation,
  evaluatePracticeAttempt,
  getScoringEngineStatus,
  getUserEvaluations,
} from './aiEvaluation.controller.js';

const aiEvaluationRouter = Router();

aiEvaluationRouter.get('/', requireAuth, getUserEvaluations);
aiEvaluationRouter.get('/status', requireAuth, getScoringEngineStatus);
aiEvaluationRouter.post('/score', requireAuth, evaluatePracticeAttempt);
aiEvaluationRouter.post('/', requireAuth, createDirectEvaluation);

export default aiEvaluationRouter;
