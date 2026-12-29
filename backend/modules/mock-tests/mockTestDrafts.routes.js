import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  getMockTestPlan, isMockDifficultyTarget, MAX_AUTOMATIC_HARD_PERCENT, MOCK_DIFFICULTY_LABELS,
  MOCK_DIFFICULTY_PERCENT_STEP, MOCK_GENERATION_PRESETS,
} from '../../shared/mockTestPlans.js';
import { MOCK_CATALOG_KINDS } from '../../shared/mockCatalogKinds.js';
import { hasMockCatalogPermission, MOCK_CATALOG_PERMISSIONS } from '../../shared/dashboardPermissions.js';
import { getMockPlanTiming, resizeMockTestPlan } from '../../shared/mockPresetPlans.js';
import { FULL_MOCK_QUESTION_RANGE, getMockTiming, isFullMockQuestionCount, orderFullMockQuestions } from '../../shared/mockTestTiming.js';
import { MAX_QUESTION_REFERENCE_ID } from '../../shared/questionReference.js';
import { requireDashboardPermission } from '../auth/auth.middleware.js';
import { listPracticeQuestionPage } from '../question-bank/questionBank.model.js';
import { staffMockQuestionPreview } from './mockExamContent.js';
import { withMockMedia } from './mockExamMedia.js';
import {
  archiveMockDraft, getMockDraft, getPublishedMock, isMockDraftCode, listMockDrafts, newMockDraftCode, reorderMockCatalog, saveMockDraft, setMockPublication,
} from './mockTestDrafts.model.js';
import {
  generateMockSections, getEligibleMockQuestions, mockQuestionReference, validateMockDraftSelection, withCurrentMockPredictions,
} from './mockTestDrafts.service.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const canView = requireDashboardPermission(...MOCK_CATALOG_PERMISSIONS.view);
const canAuthor = requireDashboardPermission(...MOCK_CATALOG_PERMISSIONS.author);
const canPublish = requireDashboardPermission(...MOCK_CATALOG_PERMISSIONS.publish);

const getPlan = (track, mode, skillSection) => typeof track === 'string' && typeof mode === 'string' &&
  getMockTestPlan(track, mode, skillSection);
const validDifficulty = (value) => typeof value === 'string' && Object.hasOwn(MOCK_DIFFICULTY_LABELS, value);
const validId = (id) => Number.isSafeInteger(id) && id > 0 && id <= MAX_QUESTION_REFERENCE_ID;
const generationMessage = `Choose a generation preset and set percentages in ${MOCK_DIFFICULTY_PERCENT_STEP}% steps totaling 100%. Difficult is capped at ${MAX_AUTOMATIC_HARD_PERCENT}%.`;

function readGenerationSettings({ difficulty, generationPreset, difficultyMix } = {}) {
  if (generationPreset === undefined && difficultyMix === undefined) return {};
  const preset = generationPreset === undefined ? difficulty : generationPreset;
  if (typeof preset !== 'string' || !Object.hasOwn(MOCK_GENERATION_PRESETS, preset)) return null;
  const mix = difficultyMix === undefined ? MOCK_GENERATION_PRESETS[preset].mix : difficultyMix;
  return isMockDifficultyTarget(mix) ? { generationPreset: preset, difficultyMix: mix } : null;
}

const fullRangeMessage = `A Full Mock Test needs ${FULL_MOCK_QUESTION_RANGE.min}–${FULL_MOCK_QUESTION_RANGE.max} questions.`;

router.get('/', canView, asyncHandler(async (req, res) => {
  const { track } = req.query;
  if (track !== undefined && track !== 'academic' && track !== 'core') return sendError(res, 'Choose a supported exam track.');
  return sendSuccess(res, await listMockDrafts(track));
}));

router.get('/questions', canAuthor, asyncHandler(async (req, res) => {
  const { track, mode, skillSection = 'all', skill, taskSlug, q, predictionOnly } = req.query;
  const plan = getPlan(track, mode, skillSection);
  if (!plan || !plan.sections.some((section) => section.skill === skill && section.tasks.some((task) => task.taskSlug === taskSlug))) {
    return sendError(res, 'Choose a question type available for this mock.');
  }
  if (predictionOnly !== undefined && predictionOnly !== '1') return sendError(res, 'Choose a supported prediction filter.');
  const page = Math.max(1, Math.min(500, Number.parseInt(req.query.page, 10) || 1));
  const result = await listPracticeQuestionPage({ track, skill, taskSlug }, {
    page, pageSize: 20, query: typeof q === 'string' ? q.trim().toLowerCase().slice(0, 120) : '', taggedPredictionsOnly: predictionOnly === '1',
  });
  const eligible = await getEligibleMockQuestions(track, result.rows.map(({ id }) => Number(id)));
  return sendSuccess(res, { ...result, rows: result.rows.flatMap(({ id }) => {
    const question = eligible.get(Number(id));
    return question && (!predictionOnly || question.isPrediction) ? [mockQuestionReference(question)] : [];
  }) });
}));

router.get('/questions/:id', canAuthor, asyncHandler(async (req, res) => {
  const { track, mode, skillSection = 'all' } = req.query;
  const plan = getPlan(track, mode, skillSection);
  const id = Number(req.params.id);
  if (!plan || !validId(id)) return sendError(res, 'Choose a question available for this mock.');
  const question = (await getEligibleMockQuestions(track, [id])).get(id);
  if (!question || !plan.sections.some(({ skill, tasks }) => skill === question.skill && tasks.some(({ taskSlug }) => taskSlug === question.taskSlug))) {
    return sendError(res, 'This question is unavailable for the selected mock.', 404);
  }
  return sendSuccess(res, staffMockQuestionPreview(question, 0));
}));

router.get('/:code/questions/:id', canView, asyncHandler(async (req, res) => {
  const draft = isMockDraftCode(req.params.code) && await getMockDraft(req.params.code);
  if (!draft) return sendError(res, 'Mock draft not found.', 404);
  const id = Number(req.params.id);
  if (!validId(id)) return sendError(res, 'Choose a question in this mock.');
  const index = draft.questions.findIndex((question) => question.id === id);
  if (index < 0) return sendError(res, 'This question is unavailable in the mock.', 404);
  if (draft.isPublished && draft.publishedRevision === draft.revision) {
    const snapshot = await getPublishedMock(draft.blueprintCode);
    const question = snapshot?.revision === draft.revision && snapshot.questions.find((entry) => entry.id === id);
    if (question) return sendSuccess(res, staffMockQuestionPreview(question, index));
  }
  const question = (await getEligibleMockQuestions(draft.track, [id])).get(id);
  if (!question) return sendError(res, 'This question is unavailable for preview.', 404);
  return sendSuccess(res, staffMockQuestionPreview(question, index));
}));

router.get('/:code', canView, asyncHandler(async (req, res) => {
  const draft = isMockDraftCode(req.params.code) && await getMockDraft(req.params.code);
  return draft ? sendSuccess(res, await withCurrentMockPredictions(draft)) : sendError(res, 'Mock draft not found.', 404);
}));

router.delete('/:code', canView, asyncHandler(async (req, res) => {
  const { code } = req.params;
  const { revision, published, publishedRevision } = req.body ?? {};
  if (!isMockDraftCode(code) || !Number.isSafeInteger(revision) || revision < 1 || typeof published !== 'boolean') {
    return sendError(res, 'Refresh the mock before deleting it.', 400);
  }
  if (published && (!Number.isSafeInteger(publishedRevision) || publishedRevision < 1)) {
    return sendError(res, 'Refresh the published version before deleting it.', 400);
  }
  const result = await archiveMockDraft(code, { revision, published, publishedRevision, canPublish: hasMockCatalogPermission(req.user, 'publish') });
  if (result === 'missing') return sendError(res, 'Mock test not found.', 404);
  if (result === 'forbidden') return sendError(res, 'Publishing permission is required to delete a live mock.', 403);
  if (result === 'changed') return sendError(res, 'The mock changed. Refresh the catalog and try again.', 409);
  return sendSuccess(res, { archived: true });
}));

router.post('/preview', canAuthor, asyncHandler(async (req, res) => {
  const { track, mode, skillSection = 'all', difficulty, questionCount, previousQuestionIds = [], catalogKind = 'preset' } = req.body ?? {};
  const base = getPlan(track, mode, skillSection);
  if (mode === 'full' && questionCount != null && !isFullMockQuestionCount(questionCount)) return sendError(res, fullRangeMessage);
  const plan = base && (questionCount == null ? base : resizeMockTestPlan(base, questionCount, track));
  if (!plan || !validDifficulty(difficulty) || typeof catalogKind !== 'string' ||
      !Object.hasOwn(MOCK_CATALOG_KINDS, catalogKind) || !Array.isArray(previousQuestionIds) ||
      previousQuestionIds.length > 120 || !previousQuestionIds.every(validId)) {
    return sendError(res, 'Choose a supported exam track, mock type and difficulty.');
  }
  const generation = readGenerationSettings(req.body);
  if (!generation) return sendError(res, generationMessage);
  const { sections, shortages, availableMix, predictionCoverage, targetAdjusted } = await generateMockSections({
    track, plan, difficulty, catalogKind, difficultyMix: generation.difficultyMix, avoid: new Set(previousQuestionIds),
  });
  if (shortages) return sendError(res, 'Some tasks have too few published questions with difficulty ratings.', 422, { shortages });
  if (!sections) return sendError(res, generation.difficultyMix ? 'The Question Bank cannot produce a set with this difficulty mix.'
    : `The bank cannot produce a mixed ${MOCK_DIFFICULTY_LABELS[difficulty]} mock for these settings.`, 422, { availableMix });
  return sendSuccess(res, {
    blueprintCode: newMockDraftCode(), track, mode, skillSection, difficulty, catalogKind, predictionCoverage, targetAdjusted,
    durationMinutes: getMockPlanTiming(track, mode, plan).durationMinutes,
    questions: sections.flatMap(({ skill, tasks }) => tasks.flatMap(({ taskSlug, questions }) =>
      questions.map((question) => ({ ...question, skill, taskSlug })))),
  });
}));

router.put('/order', canPublish, asyncHandler(async (req, res) => {
  const { track, mode, skillSection = 'all', codes, previousCodes } = req.body ?? {};
  const valid = (order) => Array.isArray(order) && order.length && order.every(isMockDraftCode) && new Set(order).size === order.length;
  if (!getPlan(track, mode, skillSection) || !valid(codes) || (previousCodes !== undefined && !valid(previousCodes))) {
    return sendError(res, 'Supply the complete mock order for the selected track and section.');
  }
  const saved = await reorderMockCatalog({ track, mode, skillSection }, codes, previousCodes);
  return saved ? sendSuccess(res, { saved: true }) : sendError(res, 'The mock catalog changed. Refresh it and try again.', 409);
}));

router.put('/:code', canAuthor, asyncHandler(async (req, res) => {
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
  const generation = readGenerationSettings(req.body);
  if (!generation) return sendError(res, generationMessage);
  const eligible = await getEligibleMockQuestions(track, questionIds);
  const questions = validateMockDraftSelection(plan, questionIds.map((id) => eligible.get(id)));
  if (!questions) return sendError(res, 'One or more questions are unavailable for this mock. Replace them before saving.', 409);
  const ordered = mode === 'full' ? orderFullMockQuestions(questions) : questions;
  const { durationMinutes } = getMockTiming(track, mode, ordered);
  const saved = await saveMockDraft({
    blueprintCode, track, mode, skillSection, title, durationMinutes, difficulty, catalogKind, revision, questions: ordered.map(mockQuestionReference),
    ...generation,
  });
  if (!saved) return sendError(res, 'This draft changed since you opened it. Reopen it from the catalog and try again.', 409);
  return sendSuccess(res, saved, 'Saved mock draft', revision ? 200 : 201);
}));

router.put('/:code/publication', canPublish, asyncHandler(async (req, res) => {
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
  return saved ? sendSuccess(res, await withCurrentMockPredictions(saved)) : sendError(res, 'The draft changed during publication. Refresh and try again.', 409);
}));

export default router;
