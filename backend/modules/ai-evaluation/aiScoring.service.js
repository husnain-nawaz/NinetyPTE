import { readFile } from 'node:fs/promises';
import { env } from '../../config/env.js';
import { resolveStoredMediaFile, saveUserVoiceAttemptFile } from '../media/voiceStorage.service.js';
import { getEssayQuestionText, isWriteEssayTask } from '../question-bank/essayQuestion.js';
import { DROPDOWN_TASK, dropdownQuestionError, readDropdownQuestion } from '../question-bank/dropdownBlanks.js';
import { DRAG_DROP_TASK, dragDropQuestionError, readDragDropQuestion } from '../question-bank/dragDropBlanks.js';
import {
  isListeningTypedBlanks,
  readTypedBlanksQuestion,
  typedBlanksQuestionError,
} from '../question-bank/typedBlanks.js';
import {
  highlightIncorrectQuestionError,
  isHighlightIncorrectTask,
  readHighlightIncorrectQuestion,
} from '../question-bank/highlightIncorrect.js';
import {
  isWriteFromDictationTask,
  readWriteFromDictationQuestion,
  writeFromDictationQuestionError,
} from '../question-bank/writeFromDictation.js';
import {
  getListeningChoiceStem,
  isListeningChoiceWithStem,
  isMcqTask,
  isStemlessListeningChoice,
  mcqOptionsError,
} from '../question-bank/mcqOptions.js';
import { getReorderParagraphs, REORDER_TASK } from '../question-bank/reorderParagraphs.js';
import { findActivePracticeQuestion } from '../question-bank/questionBank.model.js';
import { findUiControlByKey } from '../ui-control/uiControl.model.js';
import {
  countTodayUserAiEvaluations,
  ensureAiEvaluationTables,
  findPracticeSpeakingAttempt,
  getPrivateAiConfig,
  saveAiEvaluation,
  savePrivateAiConfig,
} from './aiEvaluation.model.js';
import { getWrittenSummaryTraits } from '../../shared/writtenSummary.js';
import {
  analyzeQuickDiagnosticWithGemini,
  analyzeWordPronunciationWithGemini,
  evaluateWithGemini,
  generateSpeakingSampleWithGemini,
  getGeminiProviderStatus,
} from './providers/gemini.provider.js';
import {
  evaluateObjectiveAttempt,
  precheckSpeakingAttempt,
  precheckWritingAttempt,
} from './scorers/deterministicScorer.js';
import {
  buildFallbackWordDetail,
  buildSpeechTokensAndStats,
  calibrateSpeakingScoresWithCoverage,
  extractAcceptedShortAnswers,
  isScriptedSpeakingTask,
  matchShortQuestionAnswer,
} from './scorers/speechWordAnalyzer.js';
import { buildSpokenSummaryScore, prepareSpokenSummary } from './scorers/spokenSummaryScorer.js';

const AI_SCORED_LISTENING_TASKS = new Set(['summarize-spoken-text']);
const SAMPLE_RESPONSE_GUIDANCE = new Map([
  ['describe-image', 'Introduce the image, describe its main features with accurate supporting details, and close with the main takeaway. Base any numbers or comparisons on what is visible.'],
  ['retell-lecture', 'Retell the central idea and the key supporting points in your own words.'],
  ['summarize-group-discussion', 'Give a concise paraphrase of the topic, the speakers’ main contributions, how their views relate, and any stated outcome.'],
  ['respond-to-a-situation', 'Speak directly to the person in the scenario. Address the requirements using the appropriate level of formality.'],
]);
const pendingSampleResponses = new Map();

async function resolveSampleImagePart(imageUrl) {
  const assetKey = /^\/api\/media\/file\/([a-z0-9_-]{6,96})\/?$/i.exec(imageUrl)?.[1];
  if (!assetKey) {
    const url = URL.canParse(imageUrl) ? new URL(imageUrl) : null;
    if (url?.protocol !== 'https:' || url.username || url.password) return null;
    return { fileData: { fileUri: url.href } };
  }

  if (/^voice_/i.test(assetKey)) return null;
  const stored = await resolveStoredMediaFile(assetKey);
  if (!stored || stored.meta.purpose === 'user_recording') return null;
  const mimeType = stored.meta.mimeType?.split(';')[0].trim().toLowerCase();
  if (!/^image\/(?:png|jpe?g|webp|heic|heif|gif|avif)$/.test(mimeType || '')) return null;

  const image = stored.fullPath ? await readFile(stored.fullPath) : stored.legacyBuffer;
  return image?.length ? { inlineData: { mimeType, data: image.toString('base64') } } : null;
}

export async function getPracticeSpeakingSample(userId, { track, taskSlug, questionId, evaluationId }) {
  const guidance = SAMPLE_RESPONSE_GUIDANCE.get(taskSlug);
  if (!guidance || !['academic', 'core'].includes(track) || typeof questionId !== 'string' || !questionId) {
    throw Object.assign(new Error('Select a supported practice question to get a sample response.'), { statusCode: 400 });
  }
  if (!['number', 'string'].includes(typeof evaluationId) || !/^\d+$/.test(String(evaluationId)) ||
      Number(evaluationId) < 1 || Number(evaluationId) > 0xffffffff) {
    throw Object.assign(new Error('Submit an answer before requesting an AI sample.'), { statusCode: 400 });
  }

  const question = await findActivePracticeQuestion({ track, skill: 'speaking', taskSlug, questionId });
  if (!question) {
    throw Object.assign(new Error('This practice question is no longer available.'), { statusCode: 404 });
  }
  const attemptId = Number(evaluationId);
  await ensureAiEvaluationTables();
  const attempt = await findPracticeSpeakingAttempt(userId, {
    evaluationId: attemptId, track, taskSlug, questionCode: question.questionCode,
  });
  if (!attempt) {
    throw Object.assign(new Error('This submitted answer is unavailable for this question.'), { statusCode: 404 });
  }
  const detectedTranscript = attempt.breakdown?.detectedTranscript;
  const studentResponse = typeof detectedTranscript === 'string' ? detectedTranscript.trim().slice(0, 12000) : '';
  if (!studentResponse) {
    throw Object.assign(new Error('No speech was detected in this answer. Record and submit a new response to generate a sample.'), { statusCode: 422 });
  }

  const promptText = question.promptText?.trim().slice(0, 12000) || '';
  const savedTranscript = question.transcriptText?.trim().slice(0, 12000) || '';
  const isDescribeImage = taskSlug === 'describe-image';
  const imageUrl = isDescribeImage ? question.imageUrl?.trim() || '' : '';
  if (!isDescribeImage && !promptText && !savedTranscript) {
    throw Object.assign(new Error('A passage or script is needed to generate a sample response for this question.'), { statusCode: 422 });
  }
  const transcriptText = savedTranscript === promptText ? '' : savedTranscript;
  const key = JSON.stringify([userId, attemptId, promptText, transcriptText, imageUrl]);
  if (pendingSampleResponses.has(key)) return pendingSampleResponses.get(key);

  const request = (async () => {
    const imagePart = isDescribeImage ? await resolveSampleImagePart(imageUrl) : undefined;
    if (isDescribeImage && !imagePart) {
      throw Object.assign(new Error('A supported question image is needed to generate a sample response.'), { statusCode: 422 });
    }
    const config = await getPrivateAiConfig();
    return generateSpeakingSampleWithGemini({
      guidance,
      track,
      promptText,
      transcriptText,
      studentResponse,
      imagePart,
      apiKey: config?.geminiApiKey?.trim() || undefined,
    });
  })().catch((error) => {
    if (error.statusCode === 422) throw error;
    throw Object.assign(new Error('Could not generate a sample response.'), {
      statusCode: 503,
      userMessage: 'The AI sample response is temporarily unavailable. Please try again.',
    });
  }).finally(() => pendingSampleResponses.delete(key));
  pendingSampleResponses.set(key, request);
  return request;
}

async function resolveRuntimeAiConfig() {
  const privateCfg = await getPrivateAiConfig();
  let uiCtrlLimit = null;
  try {
    const ctrl = await findUiControlByKey('ai_scoring_settings');
    const parsed = Number(ctrl?.config?.freeDailyLimit);
    if (Number.isFinite(parsed) && parsed > 0) {
      uiCtrlLimit = Math.floor(parsed);
    }
  } catch {
    // Ignore optional UI control fallback error
  }

  const apiKey = String(privateCfg?.geminiApiKey || env.geminiApiKey || '').trim();
  const model = 'gemini-3.5-flash-lite';
  const freeDailyLimit =
    privateCfg?.freeDailyLimit || uiCtrlLimit || env.aiScoreFreeDailyLimit || 10;

  return {
    apiKey,
    model,
    freeDailyLimit,
    keySource: privateCfg?.geminiApiKey ? 'admin-db' : env.geminiApiKey ? 'env' : 'none',
  };
}

function requiresAiModel(skill, taskSlug) {
  if (skill === 'speaking' || skill === 'writing') return true;
  if (skill === 'listening' && AI_SCORED_LISTENING_TASKS.has(taskSlug)) return true;
  return false;
}

/**
 * Evaluates a PTE practice or mock attempt cleanly:
 * - Objective Reading & Listening tasks run deterministically at $0 API cost.
 * - Speaking, Writing, and SST run via Gemini Free Tier with per-user daily quota enforcement.
 */
export async function scoreAndPersistAttempt(user, body = {}) {
  await ensureAiEvaluationTables();

  const track = body.track === 'core' ? 'core' : 'academic';
  const skill = String(body.skill || 'speaking').toLowerCase();
  const taskSlug = String(body.taskSlug || 'read-aloud').toLowerCase();
  const sourceType = body.sourceType === 'mock' ? 'mock' : 'practice';
  const isPracticeWriting = sourceType === 'practice' && skill === 'writing';
  const isPracticeSpokenSummary = sourceType === 'practice' && skill === 'listening' && taskSlug === 'summarize-spoken-text';
  const isPracticeEssay = isPracticeWriting && isWriteEssayTask(skill, taskSlug);
  const scoreWrittenSummary = isPracticeWriting && taskSlug === 'summarize-written-text';
  const submittedQuestionId = String(body.questionId || body.sourceRefId || '');
  const isPracticeSpeaking = sourceType === 'practice' && skill === 'speaking';
  const isPracticeDropdown = sourceType === 'practice' && skill === 'reading' && taskSlug === DROPDOWN_TASK;
  const isPracticeDragDrop = sourceType === 'practice' && skill === 'reading' && taskSlug === DRAG_DROP_TASK;
  const isPracticeTypedBlanks = sourceType === 'practice' && isListeningTypedBlanks(skill, taskSlug);
  const isPracticeHiw = sourceType === 'practice' && isHighlightIncorrectTask(skill, taskSlug);
  const isPracticeWfd = sourceType === 'practice' && isWriteFromDictationTask(skill, taskSlug);
  const isPracticeMcq = sourceType === 'practice' && ['reading', 'listening'].includes(skill) && isMcqTask(taskSlug);
  const listeningChoiceWithStem = isPracticeMcq && isListeningChoiceWithStem(skill, taskSlug);
  const stemlessListeningChoice = isPracticeMcq && isStemlessListeningChoice(skill, taskSlug);
  const isPracticeReorder = sourceType === 'practice' && skill === 'reading' && taskSlug === REORDER_TASK;
  const usesQuestionBank = isPracticeSpeaking || isPracticeSpokenSummary || isPracticeEssay ||
    isPracticeDropdown || isPracticeDragDrop || isPracticeTypedBlanks || isPracticeHiw || isPracticeWfd || isPracticeMcq || isPracticeReorder;
  const question = usesQuestionBank
    ? await findActivePracticeQuestion({ track, skill, taskSlug, questionId: submittedQuestionId })
    : null;
  if (usesQuestionBank && !question) {
    const error = new Error('This practice question is no longer available. Choose another question and try again.');
    error.statusCode = 404;
    throw error;
  }

  const scoreFromPassage = isPracticeSpeaking && isScriptedSpeakingTask(taskSlug);
  const isDiscussionSummary = isPracticeSpeaking && taskSlug === 'summarize-group-discussion';
  const savedTranscript = question?.transcriptText?.trim() || '';
  const spokenSummaryTranscript = isPracticeSpokenSummary ? savedTranscript || question.promptText?.trim() || '' : '';
  if (isPracticeSpokenSummary && !spokenSummaryTranscript) {
    const error = new Error('This question needs a saved audio transcript before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const referencePassage = isPracticeSpeaking
    ? question.promptText?.trim() || savedTranscript
    : null;
  if ((scoreFromPassage || isDiscussionSummary) && !referencePassage) {
    const error = new Error('This question needs a saved passage or transcript before it can be scored.');
    error.statusCode = 422;
    throw error;
  }

  const sourceRefId = question?.questionCode || submittedQuestionId || 'adhoc';
  const taskTitle = question ? taskSlug.replaceAll('-', ' ') : String(body.taskTitle || taskSlug);
  const dropdown = isPracticeDropdown ? readDropdownQuestion(question.promptText || '', question.modelAnswer) : null;
  if (dropdown && (!question.promptText?.trim() || dropdownQuestionError(dropdown.text, dropdown.blanks))) {
    const error = new Error('This passage needs saved dropdown choices and answers before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const dragDrop = isPracticeDragDrop ? readDragDropQuestion(question.promptText || '', question.modelAnswer) : null;
  if (dragDrop && dragDropQuestionError(dragDrop)) {
    const error = new Error('This passage needs saved blanks and correct answers before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const typedBlanks = isPracticeTypedBlanks ? readTypedBlanksQuestion(question.promptText || '', question.modelAnswer) : null;
  if (typedBlanks && (!question.audioUrl?.trim() || typedBlanksQuestionError(typedBlanks))) {
    const error = new Error('This question needs saved audio, passage blanks, and correct answers before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const hiwQuestion = isPracticeHiw ? readHighlightIncorrectQuestion(question.promptText || '', question.modelAnswer) : null;
  if (hiwQuestion && (!question.audioUrl?.trim() || highlightIncorrectQuestionError(hiwQuestion))) {
    const error = new Error('This question needs saved audio, transcription passage, and incorrect words before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const wfdQuestion = isPracticeWfd ? readWriteFromDictationQuestion(question) : null;
  if (wfdQuestion && (!question.audioUrl?.trim() || writeFromDictationQuestionError(wfdQuestion))) {
    const error = new Error('This question needs saved audio and dictation sentence before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const promptText = dropdown?.text ?? (isPracticeEssay ? getEssayQuestionText(question)
    : isPracticeMcq ? question.promptText || '' : isPracticeSpeaking || isPracticeSpokenSummary ? '' : String(body.promptText || ''));
  if (isPracticeEssay && !promptText) {
    const error = new Error('This essay needs a saved question before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const supplementalTranscript = isDiscussionSummary && savedTranscript !== referencePassage ? savedTranscript : '';
  const transcriptText = question
    ? (isPracticeWfd ? wfdQuestion.sentence : spokenSummaryTranscript || supplementalTranscript)
    : String(body.transcriptText || '');
  const modelAnswer = isPracticeMcq || isPracticeReorder || isPracticeTypedBlanks || isPracticeHiw || isPracticeWfd
    ? question.modelAnswer || {}
    : question?.modelAnswer || body.modelAnswer || {};
  if (isPracticeMcq && (!Array.isArray(modelAnswer.mcqOptions) || !modelAnswer.mcqOptions.some(option => option?.correct))) {
    const error = new Error('This question needs a saved correct option before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  if (listeningChoiceWithStem || stemlessListeningChoice) {
    const issue = !question.audioUrl?.trim()
      ? 'This question needs saved audio before it can be scored.'
      : mcqOptionsError(modelAnswer.mcqOptions, taskSlug !== 'multiple-choice-multiple', { requireLetterIds: true });
    if (issue) throw Object.assign(new Error(issue), { statusCode: 422 });
  }
  if (isPracticeReorder && getReorderParagraphs(modelAnswer).length < 2) {
    const error = new Error('This question needs saved paragraphs and their correct order before it can be scored.');
    error.statusCode = 422;
    throw error;
  }
  const acceptedAnswers = taskSlug === 'answer-short-question' ? extractAcceptedShortAnswers(modelAnswer) : [];
  const response = body.response || {};
  const responseText = isPracticeSpeaking ? '' : String(response.responseText ?? '');
  const spokenSummary = isPracticeSpokenSummary
    ? prepareSpokenSummary({ track, referenceTranscript: spokenSummaryTranscript, responseText })
    : null;

  let evaluated = null;
  let storedVoice = null;
  let activeRuntimeCfg = null;
  let usedBeforeSave = null;

  if (skill === 'speaking' && response.audioBase64) {
    storedVoice = await saveUserVoiceAttemptFile(user.id, {
      audioBase64: response.audioBase64,
      mimeType: response.audioMimeType || 'audio/webm',
      durationSeconds: response.durationSeconds || 0,
      transcriptText: (referencePassage ?? (transcriptText || promptText)).slice(0, 500),
      track,
      skill,
      taskSlug,
    }).catch(() => null);
  }

  if (!requiresAiModel(skill, taskSlug)) {
    evaluated = evaluateObjectiveAttempt({
      taskSlug,
      promptText: listeningChoiceWithStem || stemlessListeningChoice ? '' : promptText,
      transcriptText,
      modelAnswer: listeningChoiceWithStem
        ? { ...modelAnswer, stem: getListeningChoiceStem(modelAnswer, promptText) }
        : stemlessListeningChoice
          ? { ...modelAnswer, stem: undefined }
          : modelAnswer,
      dropdown,
      dragDrop,
      typedBlanks,
      response,
    });
    if (isPracticeMcq && skill === 'listening') {
      evaluated.breakdown.mcqReview.audioUrl = question.audioUrl || '';
    }
    if (evaluated?.breakdown?.typedBlanksReview) {
      evaluated.breakdown.typedBlanksReview.audioUrl = question.audioUrl || '';
    }
    if (evaluated?.breakdown?.hiwReview) {
      evaluated.breakdown.hiwReview.audioUrl = question.audioUrl || '';
    }
    if (evaluated?.breakdown?.dictationReview) {
      evaluated.breakdown.dictationReview.audioUrl = question.audioUrl || '';
    }
  } else {
    // 1. Pre-check empty/silent/too-short attempts for $0 before spending API quota
    if (skill === 'speaking') {
      if (response.isSilent) {
        evaluated = {
          overallScore: 0,
          contentScore: 0,
          pronunciationScore: 0,
          fluencyScore: 0,
          grammarScore: null,
          spellingScore: null,
          vocabularyScore: null,
          feedbackSummary:
            'No clear voice detected in your recording. Speak clearly into your microphone and retry.',
          breakdown: { reason: 'silent_recording', detectedTranscript: '' },
          modelVersion: 'deterministic-precheck',
          usedAiQuota: false,
        };
      } else {
        evaluated = precheckSpeakingAttempt({
          durationSeconds: response.durationSeconds,
          audioBase64: response.audioBase64,
          responseText,
          minimumDurationSeconds: (scoreFromPassage && taskSlug === 'repeat-sentence') || taskSlug === 'answer-short-question' ? 0.5 : 2,
        });
      }
    } else if (spokenSummary) {
      if (spokenSummary.reason) {
        evaluated = {
          ...buildSpokenSummaryScore(spokenSummary),
          modelVersion: 'deterministic-spoken-summary',
          usedAiQuota: false,
        };
      }
    } else {
      evaluated = precheckWritingAttempt({
        responseText,
        taskSlug,
      });
    }

    // 2. Call Gemini if pre-check passed
    if (!evaluated) {
      activeRuntimeCfg = await resolveRuntimeAiConfig();
      const isUnlimited = user?.role === 'superadmin' || String(user?.plan || '').toLowerCase() === 'premium';
      usedBeforeSave = await countTodayUserAiEvaluations(user.id);
      const dailyLimit = activeRuntimeCfg.freeDailyLimit;

      if (!isUnlimited && usedBeforeSave >= dailyLimit) {
        const err = new Error(
          `Free daily AI scoring limit (${dailyLimit}/${dailyLimit}) reached for today. Objective Reading/Listening tasks remain unlimited.`
        );
        err.statusCode = 429;
        throw err;
      }

      evaluated = await evaluateWithGemini({
        track,
        skill,
        taskSlug,
        taskTitle,
        promptText,
        transcriptText,
        referencePassage,
        acceptedAnswers,
        responseText,
        audioBase64: response.audioBase64,
        audioMimeType: response.audioMimeType,
        durationSeconds: response.durationSeconds,
        scoreWrittenSummary,
        spokenSummary,
        apiKeyOverride: activeRuntimeCfg.apiKey,
        modelOverride: activeRuntimeCfg.model,
      });
      evaluated.usedAiQuota = true;
    }

    if (skill === 'speaking') {
      const detectedTranscript = evaluated.breakdown?.detectedTranscript || '';
      const shortMatch = acceptedAnswers.length
        ? matchShortQuestionAnswer(detectedTranscript, acceptedAnswers)
        : null;
      const tokenReferenceText = acceptedAnswers.length
        ? shortMatch?.matchedAnswer || acceptedAnswers[0]
        : question
          ? scoreFromPassage
            ? referencePassage
            : ''
          : transcriptText || promptText;

      const { speechTokens, wordStats, coverageRatio } = buildSpeechTokensAndStats({
        referenceText: tokenReferenceText,
        detectedTranscript,
        modelWordScores: evaluated.breakdown?.wordScores || [],
        overallScore: evaluated.overallScore,
        pronunciationScore: evaluated.pronunciationScore,
        isSilent: Boolean(response.isSilent),
        requireTranscript: scoreFromPassage,
      });

      evaluated = calibrateSpeakingScoresWithCoverage({
        skill,
        taskSlug,
        evaluated,
        detectedTranscript,
        coverageRatio,
        totalRefWords: wordStats?.total || 0,
        scoreFromPassage,
        acceptedAnswers,
      });

      evaluated.breakdown = {
        ...evaluated.breakdown,
        ...(question && {
          referencePassage,
          comparisonMode: acceptedAnswers.length ? 'accepted-short-answers' : scoreFromPassage ? 'word-order' : 'key-ideas',
        }),
        ...(acceptedAnswers.length ? { acceptedAnswers, matchedAnswer: shortMatch?.matchedAnswer || null } : {}),
        speechTokens,
        wordStats,
        coverageRatio,
        durationSeconds: Math.max(0, Math.round(Number(response.durationSeconds) || 0)),
        waveformBars: Array.isArray(response.waveformBars) ? response.waveformBars.slice(0, 4096) : null,
      };
    }
  }

  if (isPracticeWriting || isPracticeSpokenSummary) {
    const duration = response.durationSeconds;
    const durationSeconds = Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : null;
    const wordCount = responseText.trim() ? responseText.trim().split(/\s+/).length : 0;
    evaluated.breakdown = {
      ...evaluated.breakdown,
      writing: { responseText, questionText: isPracticeSpokenSummary ? spokenSummaryTranscript : promptText, wordCount, durationSeconds },
    };
    if (scoreWrittenSummary && !evaluated.breakdown.writtenSummary) {
      evaluated.overallScore = 0;
      evaluated.breakdown.writtenSummary = {
        readingScore: 0,
        traits: getWrittenSummaryTraits(track).map(({ label, max }) => ({ label, max, score: 0 })),
      };
    }
  }

  const recordingUrl = storedVoice?.fileUrl || null;
  const saved = await saveAiEvaluation(user.id, {
    sourceType,
    sourceRefId,
    track,
    skill,
    taskSlug,
    overallScore: evaluated.overallScore,
    contentScore: evaluated.contentScore,
    pronunciationScore: evaluated.pronunciationScore,
    fluencyScore: evaluated.fluencyScore,
    grammarScore: evaluated.grammarScore,
    spellingScore: evaluated.spellingScore,
    vocabularyScore: evaluated.vocabularyScore,
    recordingUrl,
    feedbackSummary: evaluated.feedbackSummary,
    breakdown: evaluated.breakdown,
    modelVersion: evaluated.modelVersion,
  });

  const runtimeCfg = activeRuntimeCfg || (await resolveRuntimeAiConfig().catch(() => ({ freeDailyLimit: env.aiScoreFreeDailyLimit || 10 })));
  const dailyLimit = runtimeCfg.freeDailyLimit;
  const usedToday =
    usedBeforeSave != null
      ? usedBeforeSave + (evaluated?.usedAiQuota ? 1 : 0)
      : await countTodayUserAiEvaluations(user.id).catch(() => 0);

  return {
    evaluationId: saved.evaluationId,
    recordingUrl,
    track,
    skill,
    taskSlug,
    ...evaluated,
    quota: {
      usedToday,
      dailyLimit,
      remaining: Math.max(0, dailyLimit - usedToday),
      unlimited: user?.role === 'superadmin' || String(user?.plan || '').toLowerCase() === 'premium',
    },
  };
}

export async function getAiScoringStatusForUser(user) {
  await ensureAiEvaluationTables();
  const [usedToday, runtimeCfg] = await Promise.all([
    countTodayUserAiEvaluations(user.id),
    resolveRuntimeAiConfig(),
  ]);
  const dailyLimit = runtimeCfg.freeDailyLimit;
  return {
    ...getGeminiProviderStatus({ apiKey: runtimeCfg.apiKey, model: runtimeCfg.model }),
    keySource: runtimeCfg.keySource,
    quota: {
      usedToday,
      dailyLimit,
      remaining: Math.max(0, dailyLimit - usedToday),
      unlimited: user?.role === 'superadmin' || String(user?.plan || '').toLowerCase() === 'premium',
    },
  };
}

export async function updateAdminAiSettings({ geminiApiKey, freeDailyLimit }, user) {
  await savePrivateAiConfig({ geminiApiKey, geminiModel: 'gemini-3.5-flash-lite', freeDailyLimit });
  return getAiScoringStatusForUser(user);
}

/**
 * Generates real-time IPA & phoneme breakdown when clicking any word in the AI Score modal.
 */
export async function getWordPronunciationDetail(body = {}) {
  const word = String(body.word || '').trim();
  const wordAccuracy = Number(body.accuracy ?? 65);
  const referenceText = String(body.referenceText || '');
  const runtimeCfg = await resolveRuntimeAiConfig();

  if (!runtimeCfg.apiKey) {
    return buildFallbackWordDetail(word, wordAccuracy);
  }

  try {
    return await analyzeWordPronunciationWithGemini({
      word,
      wordAccuracy,
      referenceText,
      audioBase64: body.audioBase64 || '',
      audioMimeType: body.audioMimeType || 'audio/webm',
      apiKeyOverride: runtimeCfg.apiKey,
      modelOverride: runtimeCfg.model,
    });
  } catch {
    return buildFallbackWordDetail(word, wordAccuracy);
  }
}

/**
 * Runs real-time dashboard diagnostic checks (Pitch Analyzer, Speech Test, Listening Test)
 * via the configured Gemini model.
 */
export async function evaluateQuickAudioCheck(body = {}) {
  const mode = String(body.mode || '').toLowerCase();
  if (!['pitch', 'speech', 'listening'].includes(mode)) {
    throw Object.assign(new Error('Unsupported diagnostic mode.'), { statusCode: 400 });
  }

  const action = mode === 'listening' && body.action === 'prompt' ? 'prompt' : 'evaluate';
  const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  const userResponse = typeof body.userResponse === 'string' ? body.userResponse.trim() : '';
  const targetPrompt = typeof body.targetPrompt === 'string' ? body.targetPrompt.trim() : '';

  if (audioBase64.length > 6_000_000) {
    throw Object.assign(new Error('Audio clip is too large for a quick check. Keep recordings under 15 seconds.'), {
      statusCode: 413,
    });
  }

  if ((mode === 'pitch' || mode === 'speech') && !audioBase64) {
    throw Object.assign(new Error('Please record audio from your microphone first.'), { statusCode: 400 });
  }

  if (mode === 'listening' && action === 'evaluate') {
    if (!targetPrompt) {
      throw Object.assign(new Error('Generate and play a listening prompt first.'), { statusCode: 400 });
    }
    if (!userResponse && !audioBase64) {
      throw Object.assign(new Error('Type or speak what you heard before checking.'), { statusCode: 400 });
    }
  }

  const runtimeCfg = await resolveRuntimeAiConfig();
  return analyzeQuickDiagnosticWithGemini({
    mode,
    action,
    audioBase64,
    audioMimeType: body.audioMimeType || 'audio/webm',
    measuredPitchHz: Number(body.measuredPitchHz) || 0,
    pitchRangeHz: body.pitchRangeHz && typeof body.pitchRangeHz === 'object' ? body.pitchRangeHz : null,
    durationSeconds: Number(body.durationSeconds) || 0,
    targetPrompt,
    userResponse,
    excludeSentences: Array.isArray(body.excludeSentences) ? body.excludeSentences : [],
    apiKeyOverride: runtimeCfg.apiKey,
  });
}
