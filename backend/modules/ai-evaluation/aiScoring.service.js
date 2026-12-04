import { env } from '../../config/env.js';
import { findUiControlByKey } from '../ui-control/uiControl.model.js';
import {
  countTodayUserAiEvaluations,
  ensureAiEvaluationTables,
  getPrivateAiConfig,
  saveAiEvaluation,
  savePrivateAiConfig,
} from './aiEvaluation.model.js';
import { evaluateWithGemini, getGeminiProviderStatus } from './providers/gemini.provider.js';
import {
  evaluateObjectiveAttempt,
  precheckSpeakingAttempt,
  precheckWritingAttempt,
} from './scorers/deterministicScorer.js';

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
  const model = String(privateCfg?.geminiModel || env.geminiModel || 'gemini-3.5-flash-lite').trim();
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
  const taskTitle = String(body.taskTitle || taskSlug);
  const sourceType = body.sourceType === 'mock' ? 'mock' : 'practice';
  const sourceRefId = String(body.questionId || body.sourceRefId || 'adhoc');
  const promptText = String(body.promptText || '');
  const transcriptText = String(body.transcriptText || '');
  const modelAnswer = body.modelAnswer || {};
  const response = body.response || {};

  let evaluated = null;

  if (!requiresAiModel(skill, taskSlug)) {
    evaluated = evaluateObjectiveAttempt({
      taskSlug,
      promptText,
      transcriptText,
      modelAnswer,
      response,
    });
  } else {
    // 1. Pre-check empty/too-short attempts for $0 before spending API quota
    if (skill === 'speaking') {
      evaluated = precheckSpeakingAttempt({
        durationSeconds: response.durationSeconds,
        audioBase64: response.audioBase64,
        responseText: response.responseText,
      });
    } else {
      evaluated = precheckWritingAttempt({
        responseText: response.responseText,
      });
    }

    // 2. Call Gemini if pre-check passed
    if (!evaluated) {
      const runtimeCfg = await resolveRuntimeAiConfig();
      const isUnlimited = user?.role === 'superadmin' || String(user?.plan || '').toLowerCase() === 'premium';
      const usedToday = await countTodayUserAiEvaluations(user.id);
      const dailyLimit = runtimeCfg.freeDailyLimit;

      if (!isUnlimited && usedToday >= dailyLimit) {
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
        responseText: response.responseText,
        audioBase64: response.audioBase64,
        audioMimeType: response.audioMimeType,
        durationSeconds: response.durationSeconds,
        apiKeyOverride: runtimeCfg.apiKey,
        modelOverride: runtimeCfg.model,
      });
      evaluated.usedAiQuota = true;
    }
  }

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
    feedbackSummary: evaluated.feedbackSummary,
    breakdown: evaluated.breakdown,
    modelVersion: evaluated.modelVersion,
  });

  const usedToday = await countTodayUserAiEvaluations(user.id);
  const runtimeCfg = await resolveRuntimeAiConfig();
  const dailyLimit = runtimeCfg.freeDailyLimit;

  return {
    evaluationId: saved.evaluationId,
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

export async function updateAdminAiSettings({ geminiApiKey, geminiModel, freeDailyLimit }, user) {
  await savePrivateAiConfig({ geminiApiKey, geminiModel, freeDailyLimit });
  return getAiScoringStatusForUser(user);
}
