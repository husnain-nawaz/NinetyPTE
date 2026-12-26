import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { MOCK_DIFFICULTY_LABELS, getMockTestPlan } from '../../shared/mockTestPlans.js';
import { MAX_QUESTION_REFERENCE_ID } from '../../shared/questionReference.js';
import { getMockDraft, isMockDraftCode, listMockDrafts, newMockDraftCode, saveMockDraft } from './mockTestDrafts.model.js';
import { generateMockSections, getEligibleMockQuestions, validateMockDraftSelection } from './mockTestDrafts.service.js';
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
const draftRouter = Router();
draftRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
}, requireSuperAdmin);

const validDifficulty = (value) => typeof value === 'string' && Object.hasOwn(MOCK_DIFFICULTY_LABELS, value);
const validId = (id) => Number.isSafeInteger(id) && id > 0 && id <= MAX_QUESTION_REFERENCE_ID;

draftRouter.get('/', asyncHandler(async (_req, res) => sendSuccess(res, await listMockDrafts())));

draftRouter.get('/:code', asyncHandler(async (req, res) => {
  const draft = isMockDraftCode(req.params.code) && await getMockDraft(req.params.code);
  return draft ? sendSuccess(res, draft) : sendError(res, 'Mock draft not found.', 404);
}));

draftRouter.post('/preview', asyncHandler(async (req, res) => {
  const { track, mode, difficulty, previousQuestionIds = [] } = req.body ?? {};
  const plan = typeof track === 'string' && getMockTestPlan(track, mode);
  if (!plan || !validDifficulty(difficulty) || !Array.isArray(previousQuestionIds) ||
      previousQuestionIds.length > 100 || !previousQuestionIds.every(validId)) {
    return sendError(res, 'Choose a supported exam track, mock type and difficulty.');
  }
  const { sections, shortages, availableMix } = await generateMockSections({
    track, plan, difficulty, avoid: new Set(previousQuestionIds),
  });
  if (shortages) {
    return sendError(res, 'The question bank has too few published, ready questions with a difficulty rating.', 422, { shortages });
  }
  if (!sections) {
    return sendError(res, `The question bank cannot produce a mixed ${MOCK_DIFFICULTY_LABELS[difficulty]} test for this track.`, 422, { availableMix });
  }
  return sendSuccess(res, {
    blueprintCode: newMockDraftCode(), track, mode, difficulty, sections,
    durationMinutes: plan.durationMinutes, questionCount: plan.questionCount,
  });
}));

draftRouter.put('/:code', asyncHandler(async (req, res) => {
  const { code: blueprintCode } = req.params;
  const { track, mode, difficulty, revision, title: rawTitle, questionIds } = req.body ?? {};
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  const plan = typeof track === 'string' && getMockTestPlan(track, mode);
  if (!isMockDraftCode(blueprintCode) || !plan || !validDifficulty(difficulty) || !title ||
      Array.from(title).length > 180 || !Number.isSafeInteger(revision) || revision < 0 ||
      !Array.isArray(questionIds) || questionIds.length !== plan.questionCount ||
      !questionIds.every(validId) || new Set(questionIds).size !== questionIds.length) {
    return sendError(res, 'Enter a title and generate a complete set of questions before saving.');
  }
  const eligible = await getEligibleMockQuestions(track, questionIds);
  const sections = validateMockDraftSelection(plan, questionIds.map((id) => eligible.get(id)), difficulty);
  if (!sections) return sendError(res, 'The selected questions have changed. Generate a new set before saving.', 409);
  const saved = await saveMockDraft({ blueprintCode, track, mode, title, difficulty, revision, plan, sections });
  if (!saved) return sendError(res, 'This draft changed since you opened it. Reopen it from the catalog and try again.', 409);
  return sendSuccess(res, saved, 'Saved mock draft', revision ? 200 : 201);
}));

mockTestsRouter.use('/drafts', draftRouter);

mockTestsRouter.get(
  '/blueprints',
  asyncHandler(async (req, res) => {
    await ensureMockTestTables();
    const blueprints = await listMockBlueprints(req.query.track);
    return sendSuccess(res, blueprints, 'Loaded mock test blueprints');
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
    if (blueprintCode.toLowerCase().startsWith('apex-mock-')) {
      return sendError(res, 'Use the mock draft workflow for this test.', 400);
    }
    await ensureMockTestTables();
    const saved = await saveMockBlueprint(req.body);
    return sendSuccess(res, saved, 'Saved mock blueprint', 201);
  })
);

mockTestsRouter.get(
  '/attempts',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureMockTestTables();
    const attempts = await listUserMockAttempts(req.user.id, req.query.track);
    return sendSuccess(res, attempts, 'Loaded user mock test attempts');
  })
);

mockTestsRouter.post(
  '/attempts',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureMockTestTables();
    const created = await createUserMockAttempt(req.user.id, req.body || {});
    return sendSuccess(res, created, 'Saved mock test attempt and score report', 201);
  })
);

mockTestsRouter.delete(
  '/attempts/:id',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureMockTestTables();
    const deleted = await deleteUserMockAttempt(req.user.id, req.params.id);
    if (!deleted) {
      return sendError(res, 'Mock test attempt not found.', 404);
    }
    return sendSuccess(res, { deleted: true }, 'Deleted mock test attempt');
  })
);

mockTestsRouter.post(
  '/reports',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    if (!req.body?.description) {
      return sendError(res, 'Issue description is required.', 400);
    }
    await ensureMockTestTables();
    const report = await submitMockIssueReport(req.user.id, req.body);
    return sendSuccess(res, report, 'Submitted mock test issue report', 201);
  })
);

export default mockTestsRouter;
