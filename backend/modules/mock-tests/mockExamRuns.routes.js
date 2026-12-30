import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { isMockDraftCode } from './mockTestDrafts.model.js';
import { hasStaffMockAccess } from './mockAccess.js';
import {
  checkpointManagedMock, gradeManagedQuestion, listManagedReports, readLegacyMockReport, readManagedMock, readManagedReport, startManagedMock,
} from './mockExamRuns.model.js';

const router = Router();
router.use(requireStudentPortal, requireLiveLearning);

const uuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const validOrdinal = (value) => Number.isInteger(value) && value >= 0 && value < 120;

function responseInput(value) {
  if (value == null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  const output = {};
  const limits = { responseText: 24_000, audioBase64: 6_000_000, audioMimeType: 120 };
  for (const [key, limit] of Object.entries(limits)) {
    if (value[key] === undefined) continue;
    if (typeof value[key] !== 'string' || value[key].length > limit) return null;
    output[key] = value[key];
  }
  for (const key of ['selectedChoices', 'reorderTargetIds', 'reorderSourceIds']) {
    if (value[key] === undefined) continue;
    if (!Array.isArray(value[key]) || value[key].length > 16 || value[key].some((id) => typeof id !== 'string' || id.length > 24)) return null;
    output[key] = value[key];
  }
  for (const key of ['blankSelections', 'dropdownSelections']) {
    if (value[key] === undefined) continue;
    if (!value[key] || typeof value[key] !== 'object') return null;
    const parts = Object.entries(value[key]);
    if (parts.length > 100 || parts.some(([id, text]) => !/^\d{1,3}$/.test(id) || typeof text !== 'string' || text.length > 240)) return null;
    output[key] = Object.fromEntries(parts);
  }
  if (value.highlightedWords !== undefined) {
    if (!Array.isArray(value.highlightedWords) || value.highlightedWords.length > 1000 ||
        !value.highlightedWords.every((index) => Number.isInteger(index) && index >= 0 && index < 2000)) return null;
    output.highlightedWords = value.highlightedWords;
  }
  if (typeof value.durationSeconds === 'number' && value.durationSeconds >= 0 && value.durationSeconds <= 10_800) {
    output.durationSeconds = value.durationSeconds;
  }
  return output;
}

router.param('id', (req, res, next, rawId) => {
  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id < 1 || id > 0xffffffff) return sendError(res, 'Invalid mock attempt.');
  req.mockRunId = id;
  return next();
});

router.get('/history', asyncHandler(async (req, res) => {
  const { track } = req.query;
  if (!['core', 'academic'].includes(track)) return sendError(res, 'Choose an exam track.');
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listManagedReports(req.user.id, track));
}));

router.post('/', asyncHandler(async (req, res) => {
  const { code, version, key } = req.body ?? {};
  if (!isMockDraftCode(code) || !uuid(version) || !uuid(key)) return sendError(res, 'Choose a published mock test.');
  const started = await startManagedMock(req.user, code, version, key, req.learningStartedAt);
  return sendSuccess(res, started, 'Opened mock test', 201);
}));

router.get('/:id', asyncHandler(async (req, res) => sendSuccess(res, await readManagedMock(req.user, req.mockRunId))));

router.put('/:id/progress', asyncHandler(async (req, res) => {
  const { ordinal, response: rawResponse, advance, finish } = req.body ?? {};
  const response = responseInput(rawResponse);
  if (!validOrdinal(ordinal) || response === null) return sendError(res, 'This response exceeds the mock answer limits.');
  // Role resolution uses the auth pool, so do it before taking the learning lock.
  const staff = await hasStaffMockAccess(req.user);
  const progress = await saveLearningChange(req.user.id, req.learningStartedAt, () => checkpointManagedMock(req.user, req.mockRunId, {
    ordinal, response, advance: advance === true, finish: finish === true,
  }, staff));
  return sendSuccess(res, progress);
}));

router.post('/:id/grade', asyncHandler(async (req, res) => {
  const { ordinal } = req.body ?? {};
  if (!validOrdinal(ordinal)) return sendError(res, 'Choose a valid mock question to score.');
  return sendSuccess(res, await gradeManagedQuestion(req.user, req.mockRunId, ordinal));
}));

router.get('/:id/report', asyncHandler(async (req, res) => sendSuccess(res, await readManagedReport(req.user.id, req.mockRunId))));
router.get('/:id/saved-report', asyncHandler(async (req, res) => {
  const report = await readLegacyMockReport(req.user.id, req.mockRunId);
  return report ? sendSuccess(res, report) : sendError(res, 'Mock score report not found.', 404);
}));

export default router;
