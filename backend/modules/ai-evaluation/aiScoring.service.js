import { env } from '../../config/env.js';
import { saveUserVoiceAttemptFile } from '../media/voiceStorage.service.js';
import { findActivePracticeSpeakingQuestion } from '../question-bank/questionBank.model.js';
import { findUiControlByKey } from '../ui-control/uiControl.model.js';
import {
  countTodayUserAiEvaluations,
  ensureAiEvaluationTables,
  getPrivateAiConfig,
  saveAiEvaluation,
  savePrivateAiConfig,
} from './aiEvaluation.model.js';
import {
  analyzeWordPronunciationWithGemini,
  evaluateWithGemini,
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
  isScriptedSpeakingTask,
} from './scorers/speechWordAnalyzer.js';

const AI_SCORED_LISTENING_TASKS = new Set(['summarize-spoken-text']);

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
  const submittedQuestionId = String(body.questionId || body.sourceRefId || '');
  const usesQuestionBank = sourceType === 'practice' && skill === 'speaking';
  const question = usesQuestionBank
    ? await findActivePracticeSpeakingQuestion({ track, taskSlug, questionId: submittedQuestionId })
    : null;
  if (usesQuestionBank && !question) {
    const error = new Error('This practice question is no longer available. Choose another question and try again.');
    error.statusCode = 404;
    throw error;
  }

  const scoreFromPassage = Boolean(question) && isScriptedSpeakingTask(taskSlug);
  const referencePassage = question
    ? (question.promptText?.trim() || question.transcriptText?.trim() || '')
    : null;
  if (scoreFromPassage && !referencePassage) {
    const error = new Error('This question needs a reference passage before it can be scored.');
    error.statusCode = 422;
    throw error;
  }

  const sourceRefId = question?.questionCode || submittedQuestionId || 'adhoc';
  const taskTitle = question ? taskSlug.replaceAll('-', ' ') : String(body.taskTitle || taskSlug);
  const promptText = question ? '' : String(body.promptText || '');
  const transcriptText = question ? '' : String(body.transcriptText || '');
  const modelAnswer = body.modelAnswer || {};
  const response = body.response || {};
  const responseText = question ? '' : response.responseText;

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
      promptText,
      transcriptText,
      modelAnswer,
      response,
    });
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
          minimumDurationSeconds: scoreFromPassage && taskSlug === 'repeat-sentence' ? 0.5 : 2,
        });
      }
    } else {
      evaluated = precheckWritingAttempt({
        responseText,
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
        responseText,
        audioBase64: response.audioBase64,
        audioMimeType: response.audioMimeType,
        durationSeconds: response.durationSeconds,
        apiKeyOverride: activeRuntimeCfg.apiKey,
        modelOverride: activeRuntimeCfg.model,
      });
      evaluated.usedAiQuota = true;
    }

    if (skill === 'speaking') {
      const detectedTranscript = evaluated.breakdown?.detectedTranscript || '';
      const { speechTokens, wordStats, coverageRatio } = buildSpeechTokensAndStats({
        referenceText: question ? (scoreFromPassage ? referencePassage : '') : (transcriptText || promptText),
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
      });

      evaluated.breakdown = {
        ...evaluated.breakdown,
        ...(question && {
          referencePassage,
          comparisonMode: scoreFromPassage ? 'word-order' : 'key-ideas',
        }),
        speechTokens,
        wordStats,
        coverageRatio,
        durationSeconds: Math.max(0, Math.round(Number(response.durationSeconds) || 0)),
        waveformBars: Array.isArray(response.waveformBars) ? response.waveformBars.slice(0, 4096) : null,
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
