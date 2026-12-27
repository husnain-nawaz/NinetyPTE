import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { communityPageInput } from '../../shared/communityPages.js';
import { COMMUNITY_TIERS } from './communityScoreList.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import {
  ensureAiEvaluationTables,
  listUserAiEvaluations,
  listUserPracticeCounts,
  listCommunityScores,
  setCommunityScoreShared,
  saveAiEvaluation,
} from './aiEvaluation.model.js';
import {
  evaluateQuickAudioCheck,
  getAiScoringStatusForUser,
  getPracticeSample,
  getWordPronunciationDetail,
  scoreAndPersistAttempt,
  updateAdminAiSettings,
} from './aiScoring.service.js';

export const getUserEvaluations = asyncHandler(async (req, res) => {
  const { track, skill, taskSlug, questionId, summary } = req.query;
  if ((summary !== undefined || questionId !== undefined) && (
    !['academic', 'core'].includes(track) || !['speaking', 'writing', 'reading', 'listening'].includes(skill) ||
    typeof taskSlug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(taskSlug) ||
    (summary !== undefined && (summary !== 'counts' || questionId !== undefined)) ||
    (questionId !== undefined && (typeof questionId !== 'string' || !questionId.trim() || questionId.length > 80))
  )) {
    return sendError(res, 'Choose a practice task and a valid attempt filter.', 400);
  }
  res.setHeader('Cache-Control', 'private, no-store');
  await ensureAiEvaluationTables();
  if (summary === 'counts') {
    return sendSuccess(res, await listUserPracticeCounts(req.user.id, { track, skill, taskSlug }));
  }
  const rows = await listUserAiEvaluations(req.user.id, req.query);
  return sendSuccess(res, rows, 'Loaded AI scoring evaluations');
});

export const getCommunityScores = asyncHandler(async (req, res) => {
  const { track, taskSlug, questionId, skill, sort = 'latest', tier = 'All Scores' } = req.query;
  const page = communityPageInput(req.query);
  if (!page || !['latest', 'highest'].includes(sort) || !Object.hasOwn(COMMUNITY_TIERS, tier) ||
      !['academic', 'core'].includes(track) || typeof taskSlug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(taskSlug) ||
      typeof questionId !== 'string' || !questionId.trim() || questionId.length > 80) {
    return sendError(res, 'A track, task and question are required.', 400);
  }
  await ensureAiEvaluationTables();
  res.setHeader('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listCommunityScores({ track, taskSlug, questionId, skill, sort, tier, ...page }));
});

export const updateCommunityScoreSharing = asyncHandler(async (req, res) => {
  const { shared } = req.body || {};
  const id = Number(req.params.id);
  if (typeof shared !== 'boolean' || !Number.isSafeInteger(id) || id < 1) {
    return sendError(res, 'Invalid attempt or sharing setting.', 400);
  }
  await ensureAiEvaluationTables();
  if (!await saveLearningChange(req.user.id, req.learningStartedAt, () => setCommunityScoreShared(req.user, id, shared))) {
    return sendError(res, 'This attempt is unavailable for community sharing.', 404);
  }
  return sendSuccess(res, { shared });
});

export const getScoringEngineStatus = asyncHandler(async (req, res) => {
  const status = await getAiScoringStatusForUser(req.user);
  return sendSuccess(res, status, 'Loaded AI scoring status');
});

export const evaluatePracticeAttempt = asyncHandler(async (req, res) => {
  if (!req.body?.skill) {
    return sendError(res, 'skill is required to score this attempt.', 400);
  }
  const scored = await scoreAndPersistAttempt(req.user, req.body);
  return sendSuccess(res, scored, 'Attempt scored successfully', 201);
});

export const generatePracticeSampleResponse = asyncHandler(async (req, res) => {
  const sampleResponse = await getPracticeSample(req.user.id, req.body || {});
  return sendSuccess(res, { sampleResponse });
});

export const updateAiEngineConfig = asyncHandler(async (req, res) => {
  const status = await updateAdminAiSettings(req.body || {}, req.user);
  return sendSuccess(res, status, 'Updated AI scoring settings cleanly');
});

export const evaluateWordPronunciation = asyncHandler(async (req, res) => {
  if (!req.body?.word) {
    return sendError(res, 'word is required for pronunciation breakdown.', 400);
  }
  const detail = await getWordPronunciationDetail(req.body);
  return sendSuccess(res, detail, 'Loaded word pronunciation breakdown');
});

export const runQuickAudioCheck = asyncHandler(async (req, res) => {
  const result = await evaluateQuickAudioCheck(req.body || {});
  return sendSuccess(res, result, 'Completed real-time Gemini diagnostic');
});

export const createDirectEvaluation = asyncHandler(async (req, res) => {
  if (!req.body?.skill) {
    return sendError(res, 'skill is required for AI evaluation.', 400);
  }
  await ensureAiEvaluationTables();
  const saved = await saveLearningChange(req.user.id, req.learningStartedAt, () => saveAiEvaluation(req.user.id, req.body));
  return sendSuccess(res, saved, 'Saved AI scoring evaluation', 201);
});
