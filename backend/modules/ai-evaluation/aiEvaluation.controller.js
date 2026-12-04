import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  ensureAiEvaluationTables,
  listUserAiEvaluations,
  saveAiEvaluation,
} from './aiEvaluation.model.js';
import {
  getAiScoringStatusForUser,
  getWordPronunciationDetail,
  scoreAndPersistAttempt,
  updateAdminAiSettings,
} from './aiScoring.service.js';

export const getUserEvaluations = asyncHandler(async (req, res) => {
  await ensureAiEvaluationTables();
  const rows = await listUserAiEvaluations(req.user.id);
  return sendSuccess(res, rows, 'Loaded AI scoring evaluations');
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

export const createDirectEvaluation = asyncHandler(async (req, res) => {
  if (!req.body?.skill) {
    return sendError(res, 'skill is required for AI evaluation.', 400);
  }
  await ensureAiEvaluationTables();
  const saved = await saveAiEvaluation(req.user.id, req.body);
  return sendSuccess(res, saved, 'Saved AI scoring evaluation', 201);
});
