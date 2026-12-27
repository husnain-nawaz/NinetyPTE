import { Router } from 'express';
import { requireDashboardPermission, requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { downloadQuestionModuleArchive } from './export/questionArchive.js';
import {
  deleteQuestionAppearance,
  generateQuestionAgentAudio,
  getAdminTrackQuestions,
  getPracticeIndex,
  getPracticePage,
  getPracticeQuestion,
  getPracticeContent,
  getQuestionAppearances,
  getQuestionSummary,
  getTrackRecycleBin,
  getTrackQuestions,
  inheritCoreDraftQuestions,
  inheritCoreQuestions,
  purgeTrackQuestion,
  reportQuestionAppearance,
  restoreTrackQuestion,
  searchTrackQuestions,
  streamTrackQuestionUpdates,
  removeTrackQuestion,
  saveTrackQuestion,
  unlinkCoreTrackQuestion,
} from './questionBank.controller.js';

const questionBankRouter = Router();

questionBankRouter.get('/summary', requireDashboardPermission('questions', 'overview', 'charts'), getQuestionSummary);
questionBankRouter.post('/generate-audio', requireDashboardPermission('questions'), generateQuestionAgentAudio);
questionBankRouter.get('/:track/manage', requireDashboardPermission('questions'), getAdminTrackQuestions);
questionBankRouter.get('/:track/export.zip', requireSuperAdmin, downloadQuestionModuleArchive);
questionBankRouter.get('/:track/recycle-bin', requireDashboardPermission('questions'), getTrackRecycleBin);
questionBankRouter.post('/:track/recycle-bin/:kind/:id/restore', requireDashboardPermission('questions.delete'), restoreTrackQuestion);
questionBankRouter.delete('/:track/recycle-bin/:kind/:id', requireDashboardPermission('questions.delete'), purgeTrackQuestion);
questionBankRouter.get('/:track/updates', requireStudentPortal, streamTrackQuestionUpdates);
questionBankRouter.get('/:track/practice-index', requireStudentPortal, getPracticeIndex);
questionBankRouter.post('/:track/practice-page', requireStudentPortal, getPracticePage);
questionBankRouter.get('/:track/practice-question', requireStudentPortal, getPracticeQuestion);
questionBankRouter.get('/:track/practice-content', requireStudentPortal, getPracticeContent);
questionBankRouter.get('/:track/appearances/:questionId', requireStudentPortal, getQuestionAppearances);
questionBankRouter.post('/:track/appearances/:questionId', requireStudentPortal, requireLiveLearning, reportQuestionAppearance);
questionBankRouter.delete('/:track/appearances/:questionId/:examDate', requireStudentPortal, requireLiveLearning, deleteQuestionAppearance);
questionBankRouter.get('/:track/search', requireStudentPortal, searchTrackQuestions);
questionBankRouter.get('/:track', requireStudentPortal, getTrackQuestions);
questionBankRouter.post('/core/inherit', requireDashboardPermission('questions'), inheritCoreQuestions);
questionBankRouter.post('/core/inherit-draft', requireDashboardPermission('questions'), inheritCoreDraftQuestions);
questionBankRouter.post('/core/unlink', requireDashboardPermission('questions.delete'), unlinkCoreTrackQuestion);
questionBankRouter.post('/:track', requireDashboardPermission('questions'), saveTrackQuestion);
questionBankRouter.delete('/:track/:id', requireDashboardPermission('questions.delete'), removeTrackQuestion);

export default questionBankRouter;
