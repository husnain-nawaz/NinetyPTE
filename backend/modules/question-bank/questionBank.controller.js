import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { getDashboardMediaOwnerId } from '../auth/auth.model.js';
import { saveMediaFileToSsdStorage } from '../media/voiceStorage.service.js';
import { withQuestionMediaAssets } from '../media/media.model.js';
import { questionUploadTarget } from '../media/mediaUploadTargets.js';
import { invalidateMediaStorageIndex, invalidateQuestionMediaFolders } from '../media/mediaStorageFolders.js';
import { NEURAL_VOICE_MAP, synthesizeNeuralSpeech } from '../practice/pronunciation.service.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import {
  getAppearanceHistory, listAppearanceSignals, removeQuestionAppearance, saveQuestionAppearance,
} from '../practice/questionAppearances.model.js';
import {
  ensureQuestionBankTables,
  findActivePracticeQuestion,
  getQuestionBankSummaryCounts,
  inheritAcademicQuestionsInCore,
  listQuestionsByTrack,
  upsertQuestionInBothTracks,
  upsertQuestionInTrack,
} from './questionBank.model.js';
import { listQuestionRecycleBin, recycleQuestionInTrack, unlinkCoreQuestion, updateRecycledQuestion } from './questionRecycleBin.model.js';
import { getRequiredQuestionTrack } from './questionTracks.js';
import { DROPDOWN_TASK, dropdownQuestionError, readDropdownQuestion } from './dropdownBlanks.js';
import { DRAG_DROP_TASK, dragDropQuestionError, readDragDropQuestion } from './dragDropBlanks.js';
import {
  buildTypedBlanksTranscript,
  isListeningTypedBlanks,
  readTypedBlanksQuestion,
  typedBlanksQuestionError,
} from './typedBlanks.js';
import {
  buildHiwSpokenTranscript,
  highlightIncorrectQuestionError,
  isHighlightIncorrectTask,
  readHighlightIncorrectQuestion,
} from './highlightIncorrect.js';
import {
  isWriteFromDictationTask,
  readWriteFromDictationQuestion,
  writeFromDictationQuestionError,
} from './writeFromDictation.js';
import {
  getListeningChoiceStem,
  isListeningChoiceWithStem,
  isMcqTask,
  isReadingChoice,
  isStemlessListeningChoice,
  mcqOptionsError,
} from './mcqOptions.js';
import { REORDER_TASK, reorderQuestionError } from './reorderParagraphs.js';
import { normalizePassageDocument, passagePlainText } from './questionPassage.js';
import { getEssayTitleFromQuestion, isWriteEssayTask } from './essayQuestion.js';
import { getEssaySamples, MAX_ESSAY_SAMPLES } from './essaySamples.js';
import { getOptionalQuestionMediaTypes } from './questionVisuals.js';
import { extractAcceptedShortAnswers } from '../ai-evaluation/scorers/speechWordAnalyzer.js';
import { getQuestionBankRevision, publishQuestionBankUpdates, streamQuestionBankUpdates } from './questionBankUpdates.js';
import { refreshQuestionSearch, searchPracticeQuestions } from './questionSearch.service.js';
import { readPracticeContent, readPracticeIndex, readPracticePage, readPracticeQuestion } from './practiceQuestionReads.js';
import { ensureAiEvaluationTables, listUserPracticeCounts } from '../ai-evaluation/aiEvaluation.model.js';
import { PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../shared/practiceTasksMeta.js';
import { getPredictionCalendar, isAppearanceDate, isReportedPrediction, normalizePredictionMonth } from '../../shared/predictionCalendar.js';
import { MAX_QUESTION_REFERENCE_ID } from '../../shared/questionReference.js';

const SEARCHABLE_TASKS = new Set(PRACTICE_SKILL_GROUPS.flatMap(({ skill, tasks }) => tasks.map(({ slug }) => `${skill}/${slug}`)));

function validateTrack(track) {
  return track === 'academic' || track === 'core';
}

function isQuestionVideoUrl(value) {
  if (typeof value !== 'string' || value.length > 512) return false;
  if (/^\/api\/media\/file\/[a-z0-9_-]{6,96}$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function getQuestionUpdateScope({ params, query }) {
  const { track } = params;
  const { skill, taskType } = query;
  if (!validateTrack(track) || !['speaking', 'writing', 'reading', 'listening'].includes(skill) ||
      typeof taskType !== 'string' || !/^[a-z0-9-]{1,80}$/.test(taskType)) return null;
  return { track, skill, taskSlug: taskType };
}

export const getQuestionSummary = asyncHandler(async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  await ensureQuestionBankTables();
  const summary = await getQuestionBankSummaryCounts();
  return sendSuccess(res, summary, 'Loaded question bank summary counts');
});

export const generateQuestionAgentAudio = asyncHandler(async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const voiceId = String(req.body?.voiceId || 'female-uk').trim();
  const scope = req.body?.scope;

  if (!text || text.length > 2500) {
    return sendError(res, 'Sentence or script text (1-2500 characters) is required.', 400);
  }
  if (!NEURAL_VOICE_MAP.has(voiceId)) {
    return sendError(res, 'Selected AI voice agent is unavailable.', 400);
  }
  if (!questionUploadTarget(scope)?.purposes.includes('question_audio')) {
    return sendError(res, 'Choose a question module and track that supports audio.', 400);
  }

  const mp3Buffer = await synthesizeNeuralSpeech(text, voiceId);
  if (!mp3Buffer || !mp3Buffer.length) {
    return sendError(res, 'Unable to synthesize agent audio right now.', 503);
  }

  const ownerId = await getDashboardMediaOwnerId(req.user);
  const savedAsset = await saveMediaFileToSsdStorage(ownerId, {
    dataBase64: mp3Buffer.toString('base64'),
    mimeType: 'audio/mpeg',
    purpose: 'question_audio',
    originalName: `AI Voice - ${voiceId}.mp3`,
    transcriptText: text,
    scope,
  });
  invalidateMediaStorageIndex(ownerId);

  return sendSuccess(
    res,
    {
      ...savedAsset,
      voiceId,
    },
    'Generated and stored AI voice agent audio',
    201
  );
});

function parseDateBound(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return NaN;
  const date = new Date(value);
  const canonical = value.includes('.') ? value : value.replace(/Z$/, '.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString() === canonical ? date.getTime() / 1000 : NaN;
}

const trackQuestionsHandler = (includeTracks) => asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const { track } = req.params;
  if (!validateTrack(track)) {
    return sendError(res, 'Track must be "academic" or "core".', 400);
  }
  const questionCode = includeTracks ? req.query.questionCode : undefined;
  if (questionCode !== undefined && (typeof questionCode !== 'string' || !questionCode.trim() || questionCode.length > 64)) {
    return sendError(res, 'Enter a valid question code.', 400);
  }
  const filters = includeTracks ? req.query : {};
  const { search, difficulty, status, prediction, duplicatesOnly, linkStatus, dateOrder } = filters;
  if (
    (search !== undefined && typeof search !== 'string') ||
    (difficulty !== undefined && !['easy', 'medium', 'hard'].includes(difficulty)) ||
    (status !== undefined && !['active', 'inactive', 'draft'].includes(status)) ||
    (prediction !== undefined && !['prediction', 'standard'].includes(prediction)) ||
    (duplicatesOnly !== undefined && !['true', 'false'].includes(duplicatesOnly)) ||
    (linkStatus !== undefined && !['linked', 'unlinked'].includes(linkStatus)) ||
    (dateOrder !== undefined && !['newest', 'oldest'].includes(dateOrder))
  ) {
    return sendError(res, 'Choose valid question filters.', 400);
  }
  const createdFrom = parseDateBound(filters.createdFrom);
  const createdBefore = parseDateBound(filters.createdBefore);
  if (Number.isNaN(createdFrom) || Number.isNaN(createdBefore) || createdFrom >= createdBefore) {
    return sendError(res, 'Choose a valid creation date range.', 400);
  }
  let paging;
  const { page, pageSize } = includeTracks ? req.query : {};
  if (page !== undefined || pageSize !== undefined) {
    const requestedPage = page === undefined ? 1 : Number(page);
    const requestedSize = pageSize === undefined ? 10 : Number(pageSize);
    if (
      (page !== undefined && typeof page !== 'string') ||
      (pageSize !== undefined && typeof pageSize !== 'string') ||
      !Number.isSafeInteger(requestedPage) || requestedPage < 1 ||
      !Number.isSafeInteger(requestedSize) || requestedSize < 1 || requestedSize > 100
    ) {
      return sendError(res, 'Choose a valid page and page size.', 400);
    }
    paging = { page: requestedPage, pageSize: requestedSize };
  }
  await ensureQuestionBankTables();
  const scope = !includeTracks && getQuestionUpdateScope(req);
  if (scope) res.setHeader('X-Question-Bank-Revision', await getQuestionBankRevision(scope).catch(() => '0'));
  const data = await listQuestionsByTrack({
    track,
    skill: req.query.skill,
    taskSlug: req.query.taskType,
    predictionOnly: req.query.predictionOnly === 'true',
    includeInactive: includeTracks,
    includeTracks,
    questionCode: questionCode?.trim(),
    search: search?.trim().slice(0, 150),
    difficulty,
    status,
    prediction,
    duplicatesOnly: duplicatesOnly === 'true',
    linkStatus,
    dateOrder,
    createdFrom,
    createdBefore,
    limit: req.query.limit,
    beforeId: req.query.beforeId,
    paging,
  });
  return sendSuccess(res, data, `Loaded ${track} question bank items`);
});

export const getTrackQuestions = trackQuestionsHandler(false);
export const getAdminTrackQuestions = trackQuestionsHandler(true);

function isPracticeCode(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 64;
}

function uniqueCodes(values) {
  return [...new Set(values)].sort();
}

function withAppearance(row, signals, month) {
  const signal = signals.get(Number(row.id));
  const manual = Boolean(row.isPrediction) && (!row.predictionMonth?.trim() || normalizePredictionMonth(row.predictionMonth) === month);
  const recent = isReportedPrediction(signal);
  return { ...row, appearedCount: signal?.count ?? 0, isPrediction: manual || recent };
}

async function readAppearances(scope, rows) {
  const dates = getPredictionCalendar();
  const signals = await listAppearanceSignals(scope, { ids: rows.map(({ id }) => Number(id)), dates });
  return rows.map((row) => withAppearance(row, signals, dates.month));
}

const questionAppearanceHandler = (method) => asyncHandler(async (req, res) => {
  const scope = getQuestionUpdateScope(req);
  const { questionId: reference } = req.params;
  const id = Number(reference);
  if (!scope || !SEARCHABLE_TASKS.has(`${scope.skill}/${scope.taskSlug}`) ||
      !/^\d+$/.test(reference) || !Number.isSafeInteger(id) || id < 1 || id > MAX_QUESTION_REFERENCE_ID) {
    return sendError(res, 'Choose a valid practice question.', 400);
  }
  const question = await findActivePracticeQuestion({ ...scope, questionId: reference });
  if (Number(question?.id) !== id) return sendError(res, 'This practice question is unavailable.', 404);

  const { today } = getPredictionCalendar();
  const examDate = method === 'DELETE' ? req.params.examDate : req.body?.examDate;
  if (method !== 'GET' && !isAppearanceDate(examDate, today)) return sendError(res, 'Choose a valid exam date through today.', 400);

  const userId = req.user.id;
  res.setHeader('Cache-Control', 'private, no-store');
  if (method === 'POST') {
    const saved = await saveLearningChange(userId, req.learningStartedAt, () => saveQuestionAppearance(scope, id, userId, examDate));
    if (!saved) return sendError(res, 'You already reported this question for that date.', 409);
  }
  if (method === 'DELETE') {
    await saveLearningChange(userId, req.learningStartedAt, () => removeQuestionAppearance(scope.track, id, userId, examDate));
  }
  return sendSuccess(res, await getAppearanceHistory(scope.track, id, userId, today),
    method === 'POST' ? 'Appearance reported.' : 'OK', method === 'POST' ? 201 : 200);
});

export const getQuestionAppearances = questionAppearanceHandler('GET');
export const reportQuestionAppearance = questionAppearanceHandler('POST');
export const deleteQuestionAppearance = questionAppearanceHandler('DELETE');

export const getPracticeIndex = asyncHandler(async (req, res) => {
  const scope = getQuestionUpdateScope(req);
  const references = [].concat(req.query.reference ?? []);
  if (!scope || !SEARCHABLE_TASKS.has(`${scope.skill}/${scope.taskSlug}`) ||
      !references.length || references.length > 10 || !references.every(isPracticeCode)) {
    return sendError(res, 'Choose a practice task and up to 10 question references.', 400);
  }
  const { data, revision } = await readPracticeIndex(scope, uniqueCodes(references));
  res.setHeader('Cache-Control', 'no-store, private');
  if (revision !== null) res.setHeader('X-Question-Bank-Revision', revision);
  return sendSuccess(res, await readAppearances(scope, data));
});

function isPracticeCountsList(entries) {
  return Array.isArray(entries) && entries.length <= 2000 && entries.every((entry) =>
    Array.isArray(entry) && entry.length === 2 && isPracticeCode(entry[0]) &&
    Number.isSafeInteger(entry[1]) && entry[1] >= 0);
}

export const getPracticePage = asyncHandler(async (req, res) => {
  const scope = getQuestionUpdateScope(req);
  const {
    page = 1, pageSize = 10, sort = 'newest', difficulty = '', mediaKind = '', category = '', query = '',
    prediction = false, bookmarkStatus = '', bookmarkCodes = [],
    practiceStatus = '', practiceOverrides = [], practiceReset = false, refresh = false,
  } = req.body ?? {};
  if (!scope || !SEARCHABLE_TASKS.has(`${scope.skill}/${scope.taskSlug}`) ||
      !Number.isSafeInteger(page) || page < 1 || ![10, 40].includes(pageSize) || (pageSize === 40 && page !== 1) ||
      !['newest', 'oldest', 'appeared'].includes(sort) || !['', 'easy', 'medium', 'hard'].includes(difficulty) ||
      !['', 'audio', 'image', 'video'].includes(mediaKind) || typeof category !== 'string' || category.length > 32 ||
      typeof query !== 'string' || query.length > 150 || typeof prediction !== 'boolean' || typeof practiceReset !== 'boolean' || typeof refresh !== 'boolean' ||
      !['', 'bookmarked', 'unbookmarked'].includes(bookmarkStatus) || !['', 'practiced', 'not_practiced'].includes(practiceStatus) ||
      !Array.isArray(bookmarkCodes) || bookmarkCodes.length > 2000 || !bookmarkCodes.every(isPracticeCode) ||
      !isPracticeCountsList(practiceOverrides)) {
    return sendError(res, 'Choose a valid practice page and filters.', 400);
  }

  const getCounts = async (codes) => {
    if (practiceReset || codes?.length === 0) return [];
    await ensureAiEvaluationTables();
    return listUserPracticeCounts(req.user.id, scope, codes);
  };
  const counts = new Map();
  const overrides = new Map(practiceOverrides);
  if (practiceStatus) {
    for (const { questionId, count } of await getCounts()) counts.set(questionId, count);
    for (const [questionId, count] of overrides) counts.set(questionId, count);
  }
  const dates = getPredictionCalendar();
  const sortByAppearance = sort === 'appeared';
  const signals = sortByAppearance || prediction ? await listAppearanceSignals(scope, { dates, recentOnly: !sortByAppearance }) : null;
  const { data, revision } = await readPracticePage(scope, {
    page, pageSize, sort, difficulty, mediaKind, category, query: query.trim().replace(/^#/, '').toLowerCase(),
    prediction, predictionMonth: prediction ? dates.month : '',
    reportedPredictionIds: prediction ? [...signals].filter(([, signal]) => isReportedPrediction(signal)).map(([id]) => id).sort() : [],
    bookmarkStatus, bookmarkCodes: bookmarkStatus ? uniqueCodes(bookmarkCodes) : [],
    appeared: sortByAppearance ? [...signals].map(([id, { count }]) => [id, count]).sort() : [],
    practiceStatus, practicedCodes: [...counts].filter(([, count]) => count > 0).map(([id]) => id).sort(),
  }, refresh);
  if (!practiceStatus && pageSize === 10) {
    for (const { questionId, count } of await getCounts(data.rows.map(({ questionCode }) => questionCode)).catch(() => [])) {
      counts.set(questionId, count);
    }
  }
  const currentSignals = sortByAppearance ? signals : await listAppearanceSignals(scope, { ids: data.rows.map(({ id }) => Number(id)), dates });
  const rows = data.rows.map((row) => ({
    ...withAppearance(row, currentSignals, dates.month),
    practicedCount: overrides.get(row.questionCode) ?? counts.get(row.questionCode) ?? 0,
  }));
  res.setHeader('Cache-Control', 'no-store, private');
  if (revision !== null) res.setHeader('X-Question-Bank-Revision', revision);
  return sendSuccess(res, { ...data, rows });
});

export const getPracticeQuestion = asyncHandler(async (req, res) => {
  const scope = getQuestionUpdateScope(req);
  const { reference = '', position, navigation, refresh } = req.query;
  const positionNumber = position === undefined ? null : Number(position);
  if (!scope || !SEARCHABLE_TASKS.has(`${scope.skill}/${scope.taskSlug}`) || typeof reference !== 'string' || reference.length > 65 ||
      (position !== undefined && (reference || typeof position !== 'string' || !Number.isSafeInteger(positionNumber) || positionNumber < 1)) ||
      (navigation !== undefined && navigation !== '1') || (refresh !== undefined && refresh !== '1')) {
    return sendError(res, 'Choose a valid practice task and question reference.', 400);
  }
  const { data, location, revision } = await readPracticeQuestion(scope, {
    reference: reference.trim().replace(/^#/, ''), position: positionNumber, navigation: navigation === '1', refresh: refresh === '1',
  });
  res.setHeader('Cache-Control', 'no-store, private');
  if (revision !== null) res.setHeader('X-Question-Bank-Revision', revision);
  if (location) {
    res.setHeader('X-Practice-Position', location.position);
    res.setHeader('X-Practice-Total', location.total);
  }
  const [question] = data ? await readAppearances(scope, [data]) : [];
  return sendSuccess(res, question ?? null);
});

export const getPracticeContent = asyncHandler(async (req, res) => {
  const scope = getQuestionUpdateScope(req);
  const codes = [].concat(req.query.code ?? []);
  if (!scope || !SEARCHABLE_TASKS.has(`${scope.skill}/${scope.taskSlug}`) ||
      !codes.length || codes.length > 40 || !codes.every(isPracticeCode)) {
    return sendError(res, 'Choose a valid practice task and content request.', 400);
  }
  res.setHeader('Cache-Control', 'no-store, private');
  return sendSuccess(res, await readPracticeContent(scope, uniqueCodes(codes)));
});

export const searchTrackQuestions = asyncHandler(async (req, res) => {
  const scope = getQuestionUpdateScope(req);
  const { q = '', page = '1' } = req.query;
  const pageNumber = Number(page);
  if (!scope || !SEARCHABLE_TASKS.has(`${scope.skill}/${scope.taskSlug}`) || typeof q !== 'string' || q.length > 150 ||
      typeof page !== 'string' || !Number.isSafeInteger(pageNumber) || pageNumber < 1 || pageNumber > 1_000) {
    return sendError(res, 'Choose a valid practice task and search query.', 400);
  }
  res.setHeader('Cache-Control', 'no-store, private');
  await ensureQuestionBankTables();
  return sendSuccess(res, await searchPracticeQuestions(scope, { query: q, page: pageNumber, pageSize: 10 }));
});

export const streamTrackQuestionUpdates = asyncHandler(async (req, res) => {
  const scope = getQuestionUpdateScope(req);
  if (!scope) return sendError(res, 'A valid track, skill and task type are required.', 400);
  await streamQuestionBankUpdates(scope, res);
});

const inheritCoreLinks = (draft) => asyncHandler(async (req, res) => {
  const { questionCodes } = req.body || {};
  if (!Array.isArray(questionCodes) || !questionCodes.length || questionCodes.length > 2000 ||
      questionCodes.some((code) => typeof code !== 'string' || !code.trim() || code.length > 64)) {
    return sendError(res, draft
      ? 'Select up to 2,000 Academic questions to link as Core drafts.'
      : 'Select up to 2,000 Academic questions to inherit.', 400);
  }
  const codes = [...new Map(questionCodes.map((code) => [code.trim().toLowerCase(), code.trim()])).values()];
  await ensureQuestionBankTables();
  const { changes, ...result } = await inheritAcademicQuestionsInCore(codes, { draft });
  if (result.linked) invalidateQuestionMediaFolders();
  await publishQuestionBankUpdates(changes);
  void refreshQuestionSearch(changes);
  return sendSuccess(res, result, 'Core question inheritance saved');
});

export const inheritCoreQuestions = inheritCoreLinks(false);
export const inheritCoreDraftQuestions = inheritCoreLinks(true);

async function persistQuestion(res, track, question) {
  await ensureQuestionBankTables();
  const { changes, ...saved } = await withQuestionMediaAssets({ ...question, track }, () => question.publishToBoth === true
    ? upsertQuestionInBothTracks(track, question)
    : upsertQuestionInTrack(track, question));
  invalidateQuestionMediaFolders();
  await publishQuestionBankUpdates(changes);
  void refreshQuestionSearch(changes);
  return sendSuccess(res, saved, saved.isActive ? 'Question published' : 'Draft saved', 201);
}

function hasQuestionText(value) {
  return typeof value === 'string' && Boolean(value.trim());
}

export const saveTrackQuestion = asyncHandler(async (req, res) => {
  const { track } = req.params;
  if (!validateTrack(track)) {
    return sendError(res, 'Track must be "academic" or "core".', 400);
  }
  const { skill, taskSlug, title, isActive, publishToBoth, imageUrl, videoUrl, modelAnswer, predictionMonth } = req.body || {};
  if (!['speaking', 'writing', 'reading', 'listening'].includes(skill) ||
      typeof taskSlug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(taskSlug)) {
    return sendError(res, 'Choose a valid question task.', 400);
  }
  if (isActive !== undefined && typeof isActive !== 'boolean') {
    return sendError(res, 'Choose whether to save a draft or publish the question.', 400);
  }
  if (predictionMonth != null && predictionMonth !== '' && !normalizePredictionMonth(predictionMonth)) {
    return sendError(res, 'Choose a valid prediction month.', 400);
  }
  req.body.predictionMonth = req.body.isPrediction ? normalizePredictionMonth(predictionMonth) || null : null;
  if (title != null && (typeof title !== 'string' || Array.from(title.trim()).length > 255)) {
    return sendError(res, 'Enter a title of up to 255 characters.', 400);
  }
  if (modelAnswer != null && (typeof modelAnswer !== 'object' || Array.isArray(modelAnswer))) {
    return sendError(res, 'The question answer must be an object.', 400);
  }
  const requiredTrack = getRequiredQuestionTrack(skill, taskSlug);
  if (requiredTrack && (track !== requiredTrack || publishToBoth === true)) {
    return sendError(res, `This task is only available in ${QUESTION_TRACK_LABELS[requiredTrack]}.`, 400);
  }
  const supportsOptionalVisuals = Boolean(getOptionalQuestionMediaTypes(skill, taskSlug));
  const hasQuestionVideo = supportsOptionalVisuals && hasQuestionText(videoUrl);
  if (hasQuestionVideo && hasQuestionText(imageUrl)) {
    return sendError(res, 'Choose one visual attachment, either an image or a video.', 400);
  }
  if (videoUrl != null && videoUrl !== '' &&
      (!supportsOptionalVisuals || !isQuestionVideoUrl(videoUrl))) {
    return sendError(res, 'Choose a library video or a direct HTTPS video URL for a supported question type.', 400);
  }
  req.body.title = title?.trim() || '';
  req.body.isActive = isActive === true;
  if (!req.body.isActive) return persistQuestion(res, track, req.body);

  const document = normalizePassageDocument(req.body.promptDocument);
  const prompt = document ? passagePlainText(document) : req.body.promptText;
  const hasPrompt = hasQuestionText(prompt);
  const hasTranscript = hasQuestionText(req.body.transcriptText);
  const isEssay = isWriteEssayTask(skill, taskSlug);
  if (isEssay && hasPrompt && !req.body.title) req.body.title = getEssayTitleFromQuestion(prompt);
  if (!req.body.title) return sendError(res, isEssay ? 'Enter the essay question students will answer.' : 'Question title is required.', 400);
  if ((skill === 'writing' || (skill === 'reading' && taskSlug !== REORDER_TASK)) && !hasPrompt) {
    return sendError(res, 'Enter the passage or prompt students will read.', 400);
  }
  if (skill === 'speaking' && taskSlug === 'describe-image' && !hasQuestionText(imageUrl)) {
    return sendError(res, 'Attach an image for Describe Image.', 400);
  }
  if ((skill === 'listening' || (skill === 'speaking' && !['read-aloud', 'describe-image'].includes(taskSlug))) &&
      !hasQuestionText(req.body.audioUrl) && !hasQuestionVideo) {
    return sendError(res, supportsOptionalVisuals
      ? 'Attach the question audio or video before publishing.'
      : 'Attach the question audio before publishing.', 400);
  }
  if (['read-aloud', 'repeat-sentence', 'summarize-group-discussion', 'summarize-spoken-text'].includes(taskSlug) &&
      !hasPrompt && !hasTranscript) {
    return sendError(res, 'Enter the passage or transcript needed to score the question.', 400);
  }
  if (skill === 'reading' && taskSlug === REORDER_TASK) {
    if (typeof modelAnswer?.reorderAnswerDraft === 'string') {
      return sendError(res, 'Enter the complete correct paragraph order.', 400);
    }
    const paragraphs = req.body.modelAnswer?.reorderParagraphs;
    const issue = reorderQuestionError(paragraphs);
    if (issue) return sendError(res, issue, 400);
    req.body.promptText = null;
    req.body.promptDocument = null;
    req.body.transcriptText = null;
    req.body.modelAnswer = {
      reorderParagraphs: paragraphs.map(({ id, text, correctOrder }) => ({ id, text: text.trim(), correctOrder })),
    };
  }
  if (['reading', 'listening'].includes(skill) && isMcqTask(taskSlug)) {
    const listeningChoiceWithStem = isListeningChoiceWithStem(skill, taskSlug);
    const stemlessListeningChoice = isStemlessListeningChoice(skill, taskSlug);
    const issue = mcqOptionsError(req.body.modelAnswer?.mcqOptions, taskSlug !== 'multiple-choice-multiple', {
      requireLetterIds: listeningChoiceWithStem || stemlessListeningChoice,
    });
    if (issue) return sendError(res, issue, 400);
    if (listeningChoiceWithStem || stemlessListeningChoice) {
      const { audioUrl, modelAnswer, promptText, transcriptText } = req.body;
      const stem = listeningChoiceWithStem ? getListeningChoiceStem(modelAnswer, promptText) : '';
      if (listeningChoiceWithStem && !stem) return sendError(res, 'Enter the question shown above the answer options.', 400);
      const transcriptDoc = normalizePassageDocument(modelAnswer?.transcriptDocument);
      if (modelAnswer?.transcriptDocument != null && !transcriptDoc) {
        return sendError(res, 'Invalid audio transcript formatting.', 400);
      }
      const resolvedTranscript = transcriptDoc ? passagePlainText(transcriptDoc).trim() : String(transcriptText || '').trim();
      req.body.audioUrl = audioUrl.trim();
      req.body.promptText = null;
      req.body.promptDocument = null;
      req.body.transcriptText = resolvedTranscript || null;
      req.body.modelAnswer = {
        ...(modelAnswer?.voiceAgent ? { voiceAgent: modelAnswer.voiceAgent } : {}),
        ...(stem && { stem }),
        mcqOptions: modelAnswer.mcqOptions,
        ...(resolvedTranscript && transcriptDoc && { transcriptDocument: transcriptDoc }),
      };
    } else if (isReadingChoice(skill, taskSlug)) {
      const { stem } = req.body.modelAnswer;
      if (typeof stem !== 'string' || !stem.trim()) {
        return sendError(res, 'Enter the question students will answer below the passage.', 400);
      }
      req.body.modelAnswer.stem = stem.trim();
    }
  }
  if (skill === 'reading' && (taskSlug === DROPDOWN_TASK || taskSlug === DRAG_DROP_TASK)) {
    const doc = normalizePassageDocument(req.body.promptDocument);
    if (req.body.promptDocument != null && !doc) return sendError(res, 'Invalid passage formatting.', 400);
    const passage = doc ? passagePlainText(doc) : String(req.body.promptText || '');
    if (!passage.trim()) return sendError(res, 'Enter the question passage.', 400);
    if (taskSlug === DRAG_DROP_TASK) {
      const dragDrop = readDragDropQuestion(passage, req.body.modelAnswer);
      const issue = dragDropQuestionError(dragDrop);
      if (issue) return sendError(res, issue, 400);
      req.body.promptText = dragDrop.text;
      req.body.promptDocument = dragDrop.text === passage ? doc : null;
      req.body.modelAnswer = { dragDropWordBank: { answers: dragDrop.answers, choices: dragDrop.choices } };
    } else {
      const { text, blanks } = readDropdownQuestion(passage, req.body.modelAnswer);
      const issue = dropdownQuestionError(text, blanks);
      if (issue) return sendError(res, issue, 400);
      req.body.promptText = text;
      req.body.promptDocument = text === passage ? doc : null;
      req.body.modelAnswer = { dropdownBlanks: blanks, answers: blanks.map(blank => blank.answer) };
    }
  }
  if (isListeningTypedBlanks(skill, taskSlug)) {
    const doc = normalizePassageDocument(req.body.promptDocument);
    if (req.body.promptDocument != null && !doc) return sendError(res, 'Invalid passage formatting.', 400);
    const passage = doc ? passagePlainText(doc) : String(req.body.promptText || '');
    if (!passage.trim()) return sendError(res, 'Enter the passage with blanks.', 400);
    const typed = readTypedBlanksQuestion(passage, req.body.modelAnswer);
    const issue = typedBlanksQuestionError(typed);
    if (issue) return sendError(res, issue, 400);
    const voiceAgent = req.body.modelAnswer?.voiceAgent;
    req.body.audioUrl = req.body.audioUrl.trim();
    req.body.promptText = typed.text;
    req.body.promptDocument = typed.text === passage ? doc : null;
    req.body.transcriptText = String(req.body.transcriptText || '').trim() ||
      buildTypedBlanksTranscript(typed.text, typed.answers);
    req.body.modelAnswer = {
      ...(voiceAgent ? { voiceAgent } : {}),
      answers: typed.answers,
      typedBlanksAnswers: typed.answers,
    };
  }
  if (isHighlightIncorrectTask(skill, taskSlug)) {
    const doc = normalizePassageDocument(req.body.promptDocument);
    if (req.body.promptDocument != null && !doc) return sendError(res, 'Invalid passage formatting.', 400);
    const passage = doc ? passagePlainText(doc) : String(req.body.promptText || '');
    if (!passage.trim()) return sendError(res, 'Enter the transcription passage shown to students.', 400);
    const hiw = readHighlightIncorrectQuestion(passage, req.body.modelAnswer);
    const issue = highlightIncorrectQuestionError(hiw);
    if (issue) return sendError(res, issue, 400);
    const voiceAgent = req.body.modelAnswer?.voiceAgent;
    req.body.audioUrl = req.body.audioUrl.trim();
    req.body.promptText = hiw.text;
    req.body.promptDocument = hiw.text === passage ? doc : null;
    req.body.transcriptText = String(req.body.transcriptText || '').trim() ||
      buildHiwSpokenTranscript(hiw.tokens, hiw.targets);
    req.body.modelAnswer = {
      ...(voiceAgent ? { voiceAgent } : {}),
      highlightIncorrectWords: {
        text: hiw.text,
        incorrect: hiw.incorrect,
        targets: hiw.targets,
      },
    };
  }
  if (isWriteFromDictationTask(skill, taskSlug)) {
    const wfd = readWriteFromDictationQuestion({
      promptText: req.body.promptText,
      transcriptText: req.body.transcriptText,
      modelAnswer: req.body.modelAnswer,
    });
    const issue = writeFromDictationQuestionError(wfd);
    if (issue) return sendError(res, issue, 400);
    const voiceAgent = req.body.modelAnswer?.voiceAgent;
    req.body.audioUrl = req.body.audioUrl.trim();
    req.body.promptText = wfd.sentence;
    req.body.promptDocument = null;
    req.body.transcriptText = wfd.sentence;
    req.body.modelAnswer = {
      ...(voiceAgent ? { voiceAgent } : {}),
      referenceSentence: wfd.sentence,
    };
  }
  const samples = req.body.modelAnswer?.sampleResponses;
  if (isEssay && samples !== undefined) {
    if (!Array.isArray(samples) || samples.length > MAX_ESSAY_SAMPLES || samples.some((sample) => typeof sample !== 'string')) {
      return sendError(res, `Provide up to ${MAX_ESSAY_SAMPLES} sample essays as text.`, 400);
    }
    req.body.modelAnswer.sampleResponses = getEssaySamples(samples);
  }
  if (skill === 'speaking' && taskSlug === 'respond-to-a-situation') {
    if (imageUrl || videoUrl) return sendError(res, 'This task accepts situation text and audio only.', 400);
    if (!hasPrompt) return sendError(res, 'Provide the situation text.', 400);
  }
  if (skill === 'speaking' && taskSlug === 'answer-short-question') {
    if (imageUrl || videoUrl) return sendError(res, 'Answer Short Question accepts audio and short answers only.', 400);
    const acceptedAnswers = extractAcceptedShortAnswers(req.body.modelAnswer || {});
    if (!acceptedAnswers.length) {
      return sendError(res, 'Provide at least one accepted short answer.', 400);
    }
    req.body = {
      ...req.body,
      imageUrl: null,
      videoUrl: null,
      modelAnswer: {
        ...req.body.modelAnswer,
        acceptedAnswers,
        sampleAnswer: acceptedAnswers.join(' / '),
      },
    };
  }
  return persistQuestion(res, track, req.body);
});

export const removeTrackQuestion = asyncHandler(async (req, res) => {
  const { track, id } = req.params;
  if (!validateTrack(track)) {
    return sendError(res, 'Track must be "academic" or "core".', 400);
  }
  await ensureQuestionBankTables();
  const recycled = await recycleQuestionInTrack(track, id);
  if (!recycled) {
    return sendError(res, 'Question not found.', 404);
  }
  const { kind, changes } = recycled;
  invalidateQuestionMediaFolders();
  await publishQuestionBankUpdates(changes);
  void refreshQuestionSearch(changes);
  return sendSuccess(res, { deleted: true, kind, id, track }, 'Question moved to the Recycle Bin');
});

export const unlinkCoreTrackQuestion = asyncHandler(async (req, res) => {
  const { questionCode } = req.body || {};
  if (typeof questionCode !== 'string' || !questionCode.trim() || questionCode.length > 64) {
    return sendError(res, 'Choose a question linked to PTE Core.', 400);
  }
  await ensureQuestionBankTables();
  const result = await unlinkCoreQuestion(questionCode.trim());
  if (!result) return sendError(res, 'This question has no active Core link to unlink.', 404);
  invalidateQuestionMediaFolders();
  await publishQuestionBankUpdates(result.changes);
  void refreshQuestionSearch(result.changes);
  return sendSuccess(res, { unlinked: true }, 'Core link moved to the Recycle Bin');
});

export const getTrackRecycleBin = asyncHandler(async (req, res) => {
  const { track } = req.params;
  const { kind, skill, taskType, page = '1', pageSize = '10' } = req.query;
  if (!validateTrack(track) || !['deleted', 'unlinked'].includes(kind) ||
      ((skill !== undefined || taskType !== undefined) &&
        (typeof skill !== 'string' || typeof taskType !== 'string' || !SEARCHABLE_TASKS.has(`${skill}/${taskType}`))) ||
      typeof page !== 'string' || !Number.isSafeInteger(Number(page)) || Number(page) < 1 ||
      typeof pageSize !== 'string' || !Number.isInteger(Number(pageSize)) || Number(pageSize) < 1 || Number(pageSize) > 100) {
    return sendError(res, 'Choose a valid question module and Recycle Bin tab.', 400);
  }
  res.setHeader('Cache-Control', 'no-store, private');
  await ensureQuestionBankTables();
  return sendSuccess(res, await listQuestionRecycleBin({
    track, kind, skill, taskSlug: taskType, page: Number(page), pageSize: Number(pageSize),
  }));
});

const changeRecycledQuestion = (restore) => asyncHandler(async (req, res) => {
  const { track, kind, id } = req.params;
  const match = /^(core-)?(\d{1,10})$/.exec(id);
  const numericId = Number(match?.[2]);
  if (!validateTrack(track) || !['deleted', 'unlinked'].includes(kind) ||
      !match || numericId < 1 || numericId > 0xffffffff || (match[1] && (track !== 'core' || kind !== 'unlinked'))) {
    return sendError(res, 'Choose a valid Recycle Bin entry.', 400);
  }
  const entryId = match[1] ? `core-${numericId}` : numericId;
  await ensureQuestionBankTables();
  const result = await updateRecycledQuestion({ track, kind, entryId, restore });
  if (!result) return sendError(res, 'This entry is no longer in the Recycle Bin.', 404);
  invalidateQuestionMediaFolders();
  await publishQuestionBankUpdates(result.changes);
  void refreshQuestionSearch(result.changes);
  return sendSuccess(res, { id: entryId }, restore ? 'Question restored' : 'Entry permanently removed');
});

export const restoreTrackQuestion = changeRecycledQuestion(true);
export const purgeTrackQuestion = changeRecycledQuestion(false);
