import { Router } from 'express';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import {
  generateQuestionAgentAudio,
  getAdminTrackQuestions,
  getQuestionSummary,
  getTrackQuestions,
  inheritCoreQuestions,
  searchTrackQuestions,
  streamTrackQuestionUpdates,
  removeTrackQuestion,
  saveTrackQuestion,
} from './questionBank.controller.js';

const questionBankRouter = Router();

questionBankRouter.get('/summary', requireDashboardPermission('questions', 'overview', 'charts'), getQuestionSummary);
questionBankRouter.post('/generate-audio', requireDashboardPermission('questions'), generateQuestionAgentAudio);
questionBankRouter.get('/:track/manage', requireDashboardPermission('questions'), getAdminTrackQuestions);
questionBankRouter.get('/:track/updates', requireStudentPortal, streamTrackQuestionUpdates);
questionBankRouter.get('/:track/search', requireStudentPortal, searchTrackQuestions);
questionBankRouter.get('/:track', requireStudentPortal, getTrackQuestions);
questionBankRouter.post('/core/inherit', requireDashboardPermission('questions'), inheritCoreQuestions);
questionBankRouter.post('/:track', requireDashboardPermission('questions'), saveTrackQuestion);
questionBankRouter.delete('/:track/:id', requireDashboardPermission('questions.delete'), removeTrackQuestion);

export default questionBankRouter;
