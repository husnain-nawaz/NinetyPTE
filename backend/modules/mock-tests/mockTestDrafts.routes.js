import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { getMockTestPlan, MOCK_DIFFICULTY_LABELS } from '../../shared/mockTestPlans.js';
import { MOCK_CATALOG_KINDS } from '../../shared/mockCatalogKinds.js';
import { getMockPlanTiming, resizeMockTestPlan } from '../../shared/mockPresetPlans.js';
import { FULL_MOCK_QUESTION_RANGE, getMockTiming, isFullMockQuestionCount, orderFullMockQuestions } from '../../shared/mockTestTiming.js';
import { MAX_QUESTION_REFERENCE_ID } from '../../shared/questionReference.js';
import { requireDashboardPermission } from '../auth/auth.middleware.js';
import { listPracticeQuestionPage } from '../question-bank/questionBank.model.js';
import { withMockMedia } from './mockExamMedia.js';
import {
  getMockDraft, isMockDraftCode, listMockDrafts, newMockDraftCode, reorderMockCatalog, saveMockDraft, setMockPublication,
} from './mockTestDrafts.model.js';
import { generateMockSections, getEligibleMockQuestions, mockQuestionReference, validateMockDraftSelection } from './mockTestDrafts.service.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
}, requireDashboardPermission('mock-tests'));

const getPlan = (track, mode, skillSection) => typeof track === 'string' && typeof mode === 'string' &&
  getMockTestPlan(track, mode, skillSection);
const validDifficulty = (value) => typeof value === 'string' && Object.hasOwn(MOCK_DIFFICULTY_LABELS, value);
const validId = (id) => Number.isSafeInteger(id) && id > 0 && id <= MAX_QUESTION_REFERENCE_ID;
const fullRangeMessage = `A Full Mock Test needs ${FULL_MOCK_QUESTION_RANGE.min}–${FULL_MOCK_QUESTION_RANGE.max} questions.`;

router.get('/', asyncHandler(async (_req, res) => sendSuccess(res, await listMockDrafts())));

router.get('/questions', asyncHandler(async (req, res) => {
  const { track, mode, skillSection = 'all', skill, taskSlug, q } = req.query;
  const plan = getPlan(track, mode, skillSection);
  if (!plan || !plan.sections.some((section) => section.skill === skill && section.tasks.some((task) => task.taskSlug === taskSlug))) {
    return sendError(res, 'Choose a question type available for this mock.');
  }
  const page = Math.max(1, Math.min(500, Number.parseInt(req.query.page, 10) || 1));
  const result = await listPracticeQuestionPage({ track, skill, taskSlug }, {
    page, pageSize: 20, query: typeof q === 'string' ? q.trim().toLowerCase().slice(0, 120) : '',
    appeared: [], predictedCodes: [],
  });
  const eligible = await getEligibleMockQuestions(track, result.rows.map(({ id }) => Number(id)));
  return sendSuccess(res, { ...result, rows: result.rows.flatMap(({ id }) => {
    const question = eligible.get(Number(id));
    return question ? [mockQuestionReference(question)] : [];
  }) });
}));

router.get('/:code', asyncHandler(async (req, res) => {
  const draft = isMockDraftCode(req.params.code) && await getMockDraft(req.params.code);
  return draft ? sendSuccess(res, draft) : sendError(res, 'Mock draft not found.', 404);
}));

router.post('/preview', asyncHandler(async (req, res) => {
  const { track, mode, skillSection = 'all', difficulty, questionCount, previousQuestionIds = [] } = req.body ?? {};
  const base = getPlan(track, mode, skillSection);
  if (mode === 'full' && questionCount != null && !isFullMockQuestionCount(questionCount)) return sendError(res, fullRangeMessage);
  const plan = base && (questionCount == null ? base : resizeMockTestPlan(base, questionCount, track));
  if (!plan || !validDifficulty(difficulty) || !Array.isArray(previousQuestionIds) ||
      previousQuestionIds.length > 120 || !previousQuestionIds.every(validId)) {
    return sendError(res, 'Choose a supported exam track, mock type and difficulty.');
  }
  const { sections, shortages, availableMix } = await generateMockSections({
    track, plan, difficulty, avoid: new Set(previousQuestionIds),
  });
  if (shortages) return sendError(res, 'Some tasks have too few published questions with difficulty ratings.', 422, { shortages });
  if (!sections) return sendError(res, `The bank cannot produce a mixed ${MOCK_DIFFICULTY_LABELS[difficulty]} mock for these settings.`, 422, { availableMix });
  return sendSuccess(res, {
    blueprintCode: newMockDraftCode(), track, mode, skillSection, difficulty,
    durationMinutes: getMockPlanTiming(track, mode, plan).durationMinutes,
    questions: sections.flatMap(({ skill, tasks }) => tasks.flatMap(({ taskSlug, questions }) =>
      questions.map((question) => ({ ...question, skill, taskSlug })))),
  });
}));

router.put('/order', asyncHandler(async (req, res) => {
  const { track, mode, skillSection = 'all', codes, previousCodes } = req.body ?? {};
  const valid = (order) => Array.isArray(order) && order.length && order.every(isMockDraftCode) && new Set(order).size === order.length;
  if (!getPlan(track, mode, skillSection) || !valid(codes) || (previousCodes !== undefined && !valid(previousCodes))) {
    return sendError(res, 'Supply the complete mock order for the selected track and section.');
  }
  const saved = await reorderMockCatalog({ track, mode, skillSection }, codes, previousCodes);
  return saved ? sendSuccess(res, { saved: true }) : sendError(res, 'The mock catalog changed. Refresh it and try again.', 409);
}));

router.put('/:code', asyncHandler(async (req, res) => {
  const { code: blueprintCode } = req.params;
  const { track, mode, skillSection = 'all', difficulty, catalogKind = 'preset', revision, title: rawTitle, questionIds } = req.body ?? {};
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  const plan = getPlan(track, mode, skillSection);
  if (mode === 'full' && Array.isArray(questionIds) && questionIds.length > FULL_MOCK_QUESTION_RANGE.max) return sendError(res, fullRangeMessage);
  if (!isMockDraftCode(blueprintCode) || !plan || !validDifficulty(difficulty) || !Object.hasOwn(MOCK_CATALOG_KINDS, catalogKind) || !title ||
      Array.from(title).length > 180 || !Number.isSafeInteger(revision) || revision < 0 ||
      !Array.isArray(questionIds) || !questionIds.length || questionIds.length > 120 ||
      !questionIds.every(validId) || new Set(questionIds).size !== questionIds.length) {
    return sendError(res, 'Enter a name and select up to 120 unique questions.');
  }
  const eligible = await getEligibleMockQuestions(track, questionIds);
  const questions = validateMockDraftSelection(plan, questionIds.map((id) => eligible.get(id)));
  if (!questions) return sendError(res, 'One or more questions are unavailable for this mock. Replace them before saving.', 409);
  const ordered = mode === 'full' ? orderFullMockQuestions(questions) : questions;
  const { durationMinutes } = getMockTiming(track, mode, ordered);
  const saved = await saveMockDraft({
    blueprintCode, track, mode, skillSection, title, durationMinutes, difficulty, catalogKind, revision, questions: ordered.map(mockQuestionReference),
  });
  if (!saved) return sendError(res, 'This draft changed since you opened it. Reopen it from the catalog and try again.', 409);
  return sendSuccess(res, saved, 'Saved mock draft', revision ? 200 : 201);
}));

router.put('/:code/publication', asyncHandler(async (req, res) => {
  const { published, revision } = req.body ?? {};
  const draft = isMockDraftCode(req.params.code) && await getMockDraft(req.params.code);
  if (!draft) return sendError(res, 'Mock draft not found.', 404);
  if (typeof published !== 'boolean' || revision !== draft.revision) return sendError(res, 'Refresh the draft before changing publication.', 409);
  let questions = null;
  if (published) {
    if (draft.mode === 'full' && !isFullMockQuestionCount(draft.questions.length)) return sendError(res, fullRangeMessage, 422);
    const plan = getPlan(draft.track, draft.mode, draft.skillSection);
    const eligible = await getEligibleMockQuestions(draft.track, draft.questions.map(({ id }) => id));
    const selected = draft.questions.map(({ id }) => eligible.get(id));
    if (selected.some((question) => !question)) return sendError(res, 'Some saved questions are unavailable. Replace them and save the draft first.', 409);
    questions = validateMockDraftSelection(plan, selected, true);
    if (!questions) {
      const selectedTypes = new Set(selected.map(({ skill, taskSlug }) => `${skill}/${taskSlug}`));
      const missing = plan.sections.flatMap(({ skill, tasks }) => tasks.filter(({ taskSlug }) =>
        !selectedTypes.has(`${skill}/${taskSlug}`)).map(({ title }) => title));
      return sendError(res, `Include every question type before publishing. Missing types: ${missing.join(', ')}.`, 422);
    }
  }
  const saved = published ? await withMockMedia(questions, () => setMockPublication(draft, questions))
    : await setMockPublication(draft, null);
  return saved ? sendSuccess(res, saved) : sendError(res, 'The draft changed during publication. Refresh and try again.', 409);
}));

export default router;
