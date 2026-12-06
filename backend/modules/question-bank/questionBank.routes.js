import { Router } from 'express';
import { requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  generateQuestionAgentAudio,
  getAdminTrackQuestions,
  getQuestionSummary,
  getTrackQuestions,
  streamTrackQuestionUpdates,
  removeTrackQuestion,
  saveTrackQuestion,
} from './questionBank.controller.js';

const questionBankRouter = Router();

questionBankRouter.get('/summary', requireSuperAdmin, getQuestionSummary);
questionBankRouter.post('/generate-audio', requireSuperAdmin, generateQuestionAgentAudio);
questionBankRouter.get('/:track/manage', requireSuperAdmin, getAdminTrackQuestions);
questionBankRouter.get('/:track/updates', streamTrackQuestionUpdates);
questionBankRouter.get('/:track', getTrackQuestions);
questionBankRouter.post('/:track', requireSuperAdmin, saveTrackQuestion);
questionBankRouter.delete('/:track/:id', requireSuperAdmin, removeTrackQuestion);

export default questionBankRouter;
