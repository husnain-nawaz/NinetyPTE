import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { communityPageInput } from '../../shared/communityPages.js';
import { COMMUNITY_TIERS } from './communityScoreList.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { practiceSubmissionHandler, savePracticeSubmission } from '../practice/practiceSubmissionQuota.js';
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

function readHistoryInstant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value ? date : null;
}

export const getUserEvaluations = asyncHandler(async (req, res) => {
  const { track, skill, taskSlug, questionId, summary, createdFrom, createdBefore } = req.query;
  if ((summary !== undefined || questionId !== undefined) && (
    !['academic', 'core'].includes(track) || !['speaking', 'writing', 'reading', 'listening'].includes(skill) ||
    typeof taskSlug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(taskSlug) ||
    (summary !== undefined && (summary !== 'counts' || questionId !== undefined)) ||
    (questionId !== undefined && (typeof questionId !== 'string' || !questionId.trim() || questionId.length > 80))
  )) {
    return sendError(res, 'Choose a practice task and a valid attempt filter.', 400);
  }
  const from = readHistoryInstant(createdFrom);
  const before = readHistoryInstant(createdBefore);
  if ((createdFrom !== undefined || createdBefore !== undefined) && (
    !from || !before || before <= from || !['academic', 'core'].includes(track) || summary !== undefined
  )) {
    return sendError(res, 'Choose a valid practice history date range.', 400);
  }
  res.setHeader('Cache-Control', 'private, no-store');
  await ensureAiEvaluationTables();
  if (summary === 'counts') {
    return sendSuccess(res, await listUserPracticeCounts(req.user.id, { track, skill, taskSlug }));
  }
  const rows = await listUserAiEvaluations(req.user.id, { ...req.query, createdFrom: from, createdBefore: before });
  return sendSuccess(res, rows, 'Loaded AI scoring evaluations');
});

export const getCommunityScores = asyncHandler(async (req, res) => {
  const { track, taskSlug, questionId, skill, sort = 'latest', tier = 'All Scores' } = req.query;
  const page = communityPageInput(req.query);
  const evaluationId = req.query.evaluationId === undefined ? undefined : Number(req.query.evaluationId);
  if (evaluationId !== undefined && (!Number.isSafeInteger(evaluationId) || evaluationId < 1)) {
    return sendError(res, 'Choose a valid practice attempt.', 400);
  }
  if (!page || !['latest', 'highest'].includes(sort) || !Object.hasOwn(COMMUNITY_TIERS, tier) ||
      !['academic', 'core'].includes(track) || typeof taskSlug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(taskSlug) ||
      typeof questionId !== 'string' || !questionId.trim() || questionId.length > 80) {
    return sendError(res, 'A track, task and question are required.', 400);
  }
  await ensureAiEvaluationTables();
  res.setHeader('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listCommunityScores({ track, taskSlug, questionId, viewerId: req.user.id, skill, sort, tier, evaluationId, ...page }));
});

export const updateCommunityScoreSharing = asyncHandler(async (req, res) => {
  const { shared } = req.body || {};
  const id = Number(req.params.id);
  if (typeof shared !== 'boolean' || !Number.isSafeInteger(id) || id < 1) {
    return sendError(res, 'Invalid attempt or sharing setting.', 400);
  }
  await ensureAiEvaluationTables();
  const visibility = await saveLearningChange(req.user.id, req.learningStartedAt, () => setCommunityScoreShared(req.user, id, shared));
  if (!visibility) {
    return sendError(res, 'This attempt is unavailable for community sharing.', 404);
  }
  return sendSuccess(res, visibility);
});

export const getScoringEngineStatus = asyncHandler(async (req, res) => {
  const status = await getAiScoringStatusForUser(req.user);
  return sendSuccess(res, status, 'Loaded AI scoring status');
});

export const evaluatePracticeAttempt = practiceSubmissionHandler(async (req, res) => {
  if (!req.body?.skill) {
    return sendError(res, 'skill is required to score this attempt.', 400);
  }
  if (req.body.sourceType === 'mock') return sendError(res, 'Open the mock test to submit an answer.', 400);
  const scored = await scoreAndPersistAttempt(req.user, req.body, { startedAt: req.learningStartedAt });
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

export const createDirectEvaluation = practiceSubmissionHandler(async (req, res) => {
  if (!req.body?.skill) {
    return sendError(res, 'skill is required for AI evaluation.', 400);
  }
  await ensureAiEvaluationTables();
  if (req.body.sourceType === 'mock') return sendError(res, 'Open the mock test to submit an answer.', 400);
  const saved = await savePracticeSubmission(req.user, req.learningStartedAt,
    (createdAt) => saveAiEvaluation(req.user.id, req.body, { createdAt }));
  return sendSuccess(res, saved, 'Saved AI scoring evaluation', 201);
});
