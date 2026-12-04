import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import {
  deleteQuestionInTrack,
  ensureQuestionBankTables,
  getQuestionBankSummaryCounts,
  listQuestionsByTrack,
  upsertQuestionInTrack,
} from './questionBank.model.js';

function validateTrack(track) {
  return track === 'academic' || track === 'core';
}

export const getQuestionSummary = asyncHandler(async (_req, res) => {
  await ensureQuestionBankTables();
  const summary = await getQuestionBankSummaryCounts();
  return sendSuccess(res, summary, 'Loaded question bank summary counts');
});

export const getTrackQuestions = asyncHandler(async (req, res) => {
  const { track } = req.params;
  if (!validateTrack(track)) {
    return sendError(res, 'Track must be "academic" or "core".', 400);
  }
  await ensureQuestionBankTables();
  const items = await listQuestionsByTrack({
    track,
    skill: req.query.skill,
    taskSlug: req.query.taskType,
    predictionOnly: req.query.predictionOnly === 'true',
    includeInactive: req.query.includeInactive === 'true',
    limit: req.query.limit,
  });
  return sendSuccess(res, items, `Loaded ${track} question bank items`);
});

export const saveTrackQuestion = asyncHandler(async (req, res) => {
  const { track } = req.params;
  if (!validateTrack(track)) {
    return sendError(res, 'Track must be "academic" or "core".', 400);
  }
  const { skill, taskSlug, title } = req.body || {};
  if (!skill || !taskSlug || !title) {
    return sendError(res, 'skill, taskSlug, and title are required.', 400);
  }
  await ensureQuestionBankTables();
  const saved = await upsertQuestionInTrack(track, req.body);
  return sendSuccess(res, saved, 'Saved question to dedicated track database', 201);
});

export const removeTrackQuestion = asyncHandler(async (req, res) => {
  const { track, id } = req.params;
  if (!validateTrack(track)) {
    return sendError(res, 'Track must be "academic" or "core".', 400);
  }
  await ensureQuestionBankTables();
  const deleted = await deleteQuestionInTrack(track, id);
  if (!deleted) {
    return sendError(res, 'Question not found.', 404);
  }
  return sendSuccess(res, { deleted: true, id, track }, 'Question removed cleanly');
});
