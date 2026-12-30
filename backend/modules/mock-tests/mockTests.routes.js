import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { isCustomMockId } from '../../shared/customMockId.js';
import { hasDashboardPermission, MOCK_CATALOG_PERMISSIONS } from '../../shared/dashboardPermissions.js';
import { requireDashboardPermission, requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { listPublishedMocks } from './mockTestDrafts.model.js';
import { getMockAccess, unlockCustomMock } from './mockAccess.js';
import draftRouter from './mockTestDrafts.routes.js';
import runRouter from './mockExamRuns.routes.js';
import {
  createUserMockAttempt,
  deleteUserMockAttempt,
  ensureMockTestTables,
  listMockBlueprints,
  listUserMockAttempts,
  saveMockBlueprint,
  submitMockIssueReport,
} from './mockTests.model.js';

const mockTestsRouter = Router();
mockTestsRouter.use('/drafts', draftRouter);
mockTestsRouter.use('/runs', runRouter);
mockTestsRouter.get('/access', requireStudentPortal, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await getMockAccess(req.user));
}));
mockTestsRouter.post('/custom/unlock', requireStudentPortal, requireLiveLearning, asyncHandler(async (req, res) => {
  const { id, track } = req.body ?? {};
  if (!isCustomMockId(id, track)) return sendError(res, 'Choose a custom mock test.');
  const access = await unlockCustomMock(req.user, id, req.learningStartedAt);
  return sendSuccess(res, access);
}));
mockTestsRouter.get('/catalog', asyncHandler(async (req, res) => {
  const { track } = req.query;
  if (track !== 'core' && track !== 'academic') return sendError(res, 'Choose an exam track.');
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, await listPublishedMocks(track));
}));

mockTestsRouter.get(
  '/blueprints',
  requireDashboardPermission(...MOCK_CATALOG_PERMISSIONS.view),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const blueprints = await listMockBlueprints(req.query.track);
    const rows = hasDashboardPermission(req.user, 'mock-tests') ? blueprints : blueprints.map(({ sections: _sections, ...row }) => row);
    return sendSuccess(res, rows, 'Loaded mock test blueprints');
  })
);

mockTestsRouter.post(
  '/blueprints',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const { blueprintCode, title } = req.body || {};
    if (typeof blueprintCode !== 'string' || !blueprintCode || !title) {
      return sendError(res, 'blueprintCode and title are required.', 400);
    }
    if (blueprintCode.toLowerCase().startsWith('apex-mock-') || ['core-full-free', 'academic-full-free'].includes(blueprintCode.toLowerCase())) {
      return sendError(res, 'Use the mock draft workflow for this test.', 400);
    }
    const saved = await saveMockBlueprint(req.body);
    return sendSuccess(res, saved, 'Saved mock blueprint', 201);
  })
);

mockTestsRouter.get(
  '/attempts',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    await ensureMockTestTables();
    const attempts = await listUserMockAttempts(req.user.id, req.query.track);
    return sendSuccess(res, attempts, 'Loaded user mock test attempts');
  })
);

mockTestsRouter.post(
  '/attempts',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    if (String(req.body?.blueprintCode ?? '').toLowerCase().startsWith('apex-mock-')) {
      return sendError(res, 'Submit this test through its published exam session.');
    }
    await ensureMockTestTables();
    const created = await saveLearningChange(req.user.id, req.learningStartedAt, () => createUserMockAttempt(req.user.id, req.body || {}));
    return sendSuccess(res, created, 'Saved mock test attempt and score report', 201);
  })
);

mockTestsRouter.delete(
  '/attempts/:id',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    await ensureMockTestTables();
    const deleted = await saveLearningChange(req.user.id, req.learningStartedAt, () => deleteUserMockAttempt(req.user.id, req.params.id));
    if (!deleted) {
      return sendError(res, 'Mock test attempt not found.', 404);
    }
    return sendSuccess(res, { deleted: true }, 'Deleted mock test attempt');
  })
);

mockTestsRouter.post(
  '/reports',
  requireStudentPortal,
  requireLiveLearning,
  asyncHandler(async (req, res) => {
    if (!req.body?.description) {
      return sendError(res, 'Issue description is required.', 400);
    }
    await ensureMockTestTables();
    const report = await saveLearningChange(req.user.id, req.learningStartedAt, () => submitMockIssueReport(req.user.id, req.body));
    return sendSuccess(res, report, 'Submitted mock test issue report', 201);
  })
);

export default mockTestsRouter;
