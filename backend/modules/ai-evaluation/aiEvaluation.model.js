import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { getReorderReview, REORDER_TASK } from '../question-bank/reorderParagraphs.js';
import { DRAG_DROP_TASK, getDragDropReview } from '../question-bank/dragDropBlanks.js';
import { getTypedBlanksReview, TYPED_BLANKS_TASK } from '../question-bank/typedBlanks.js';
import { getHiwReview, HIW_TASK } from '../question-bank/highlightIncorrect.js';
import { getDictationReview, WFD_TASK } from '../question-bank/writeFromDictation.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { communityPageResult } from '../../shared/communityPages.js';
import { readCommunityScorePage } from './communityScoreList.js';
import { getOwnedVoiceAssetKey } from '../media/media.model.js';

let aiTablesReadyPromise = null;

/**
 * Ensures AI scoring & feedback table (`u340392193_npte_ai_eval`) and private admin AI key store (`u340392193_npte_admin`) exist.
 */
export function ensureAiEvaluationTables() {
  if (!aiTablesReadyPromise) {
    aiTablesReadyPromise = (async () => {
      await ensureTables('aiEval', ['ai_evaluations', 'community_recordings']);
      await ensureTables('admin', ['admin_ai_config']);
    })().catch((err) => {
      aiTablesReadyPromise = null;
      throw err;
    });
  }
  return aiTablesReadyPromise;
}

export async function getPrivateAiConfig() {
  try {
    const source = await getDataSource('admin');
    const rows = await source.getRepository('admin_ai_config').createQueryBuilder()
      .select([
        'gemini_api_key AS geminiApiKey', 'gemini_model AS geminiModel', 'free_daily_limit AS freeDailyLimit',
      ])
      .where('id = 1')
      .limit(1)
      .getRawMany();
    return rows?.[0] || null;
  } catch {
    return null;
  }
}

export async function savePrivateAiConfig({ geminiApiKey, geminiModel, freeDailyLimit }) {
  await ensureAiEvaluationTables();
  const source = await getDataSource('admin');
  const existing = await getPrivateAiConfig();
  const nextKey =
    typeof geminiApiKey === 'string' && geminiApiKey.trim()
      ? geminiApiKey.trim()
      : existing?.geminiApiKey || null;
  const nextModel =
    typeof geminiModel === 'string' && geminiModel.trim()
      ? geminiModel.trim()
      : existing?.geminiModel || null;
  const nextLimit =
    freeDailyLimit != null && Number.isFinite(Number(freeDailyLimit))
      ? Math.max(1, Math.floor(Number(freeDailyLimit)))
      : existing?.freeDailyLimit || null;

  await source.createQueryBuilder().insert().into('admin_ai_config')
    .values(scalarFields({
      id: 1,
      gemini_api_key: nextKey,
      gemini_model: nextModel,
      free_daily_limit: nextLimit,
    }))
    .orUpdate(['gemini_api_key', 'gemini_model', 'free_daily_limit'])
    .updateEntity(false).execute();

  return getPrivateAiConfig();
}

function limitToPracticeTask(query, { track, skill, taskSlug }) {
  return query.andWhere("e.track = :track AND e.skill = :skill AND e.task_slug = :taskSlug AND e.source_type = 'practice'",
    { track, skill, taskSlug });
}

export async function listUserPracticeCounts(userId, scope, questionIds) {
  if (questionIds?.length === 0) return [];
  const source = await getDataSource('aiEval');
  const query = source.getRepository('ai_evaluations').createQueryBuilder('e')
    .select('e.source_ref_id', 'questionId')
    .addSelect('COUNT(*)', 'count')
    .where('e.user_id = :userId', scalarFields({ userId }))
    .andWhere(visibleLearningData('ai_evaluations', 'e'))
    .groupBy('e.source_ref_id');
  if (questionIds) query.andWhere('e.source_ref_id IN (:...questionIds)', { questionIds });
  const rows = await limitToPracticeTask(query, scope).getRawMany();
  return rows.map(({ questionId, count }) => ({ questionId, count: Number(count) }));
}

export async function listUserAiEvaluations(userId, { track, skill, taskSlug, questionId, sourceType, createdFrom, createdBefore } = {}) {
  const source = await getDataSource('aiEval');
  const scoped = [track, skill, taskSlug].every(value => typeof value === 'string' && value.length > 0);
  const query = source.createQueryBuilder()
    .select([
      'e.id AS id', 'c.evaluation_id IS NOT NULL AS communityShared', 'source_type AS sourceType',
      'source_ref_id AS sourceRefId', 'track', 'skill',
      'task_slug AS taskSlug', 'overall_score AS overallScore', 'content_score AS contentScore',
      'pronunciation_score AS pronunciationScore', 'fluency_score AS fluencyScore', 'grammar_score AS grammarScore',
      'spelling_score AS spellingScore', 'vocabulary_score AS vocabularyScore', 'recording_url AS recordingUrl',
      'feedback_summary AS feedbackSummary', 'breakdown_json AS breakdown', 'model_version AS modelVersion',
      'created_at AS createdAt',
    ])
    .from('ai_evaluations', 'e')
    .leftJoin('community_recordings', 'c', 'c.evaluation_id = e.id')
    .where('user_id = :userId', scalarFields({ userId }))
    .andWhere(visibleLearningData('ai_evaluations', 'e'))
    .orderBy('e.id', 'DESC');
  if (createdFrom && createdBefore) {
    query.andWhere('e.created_at >= :createdFrom AND e.created_at < :createdBefore', { createdFrom, createdBefore });
  }
  if (scoped) {
    limitToPracticeTask(query, { track, skill, taskSlug });
    if (questionId) query.andWhere('e.source_ref_id = :questionId', scalarFields({ questionId }));
  } else {
    if (track === 'academic' || track === 'core') query.andWhere('e.track = :track', { track });
    if (sourceType === 'practice') {
      query.andWhere("e.source_type = 'practice'").orderBy('e.created_at', 'DESC').addOrderBy('e.id', 'DESC');
    }
    query.limit(100);
  }
  const rows = await query.getRawMany();
  return rows.map((row) => ({ ...row, breakdown: parseJsonColumn(row.breakdown, null) }));
}

export async function findPracticeAttemptForSample(userId, { evaluationId, track, skill, taskSlug, questionCode }) {
  const source = await getDataSource('aiEval');
  const row = await source.createQueryBuilder()
    .select('e.breakdown_json', 'breakdown')
    .from('ai_evaluations', 'e')
    .where('e.id = :evaluationId AND e.user_id = :userId', scalarFields({ evaluationId, userId }))
    .andWhere(visibleLearningData('ai_evaluations', 'e'))
    .andWhere("e.source_type = 'practice' AND e.skill = :skill", { skill })
    .andWhere('e.track = :track AND e.task_slug = :taskSlug AND e.source_ref_id = :questionCode', { track, taskSlug, questionCode })
    .getRawOne();
  return row ? { breakdown: parseJsonColumn(row.breakdown, null) } : null;
}

export async function setCommunityScoreShared(user, evaluationId, shared) {
  const source = await getDataSource('aiEval');
  const attempt = await source.getRepository('ai_evaluations').createQueryBuilder()
    .select(['skill', 'task_slug AS taskSlug', 'recording_url AS url', 'breakdown_json AS breakdown'])
    .where("id = :evaluationId AND user_id = :id AND source_type = 'practice'", scalarFields({ evaluationId, id: user.id }))
    .andWhere(visibleLearningData('ai_evaluations'))
    .andWhere("(skill = 'speaking' OR (skill = 'reading' AND task_slug IN (:reorderTask, :dragDropTask)) OR (skill = 'listening' AND task_slug IN (:typedBlanksTask, :hiwTask, :wfdTask)))",
      { reorderTask: REORDER_TASK, dragDropTask: DRAG_DROP_TASK, typedBlanksTask: TYPED_BLANKS_TASK, hiwTask: HIW_TASK, wfdTask: WFD_TASK })
    .getRawOne();
  if (!attempt) return false;
  if (shared) {
    if (attempt.skill === 'speaking') {
      if (!await getOwnedVoiceAssetKey(attempt.url, Number(user.id))) return false;
    } else {
      const readReview = attempt.skill === 'listening'
        ? attempt.taskSlug === HIW_TASK
          ? getHiwReview
          : attempt.taskSlug === WFD_TASK
            ? getDictationReview
            : getTypedBlanksReview
        : attempt.taskSlug === REORDER_TASK
          ? getReorderReview
          : getDragDropReview;
      if (!readReview(parseJsonColumn(attempt.breakdown, null))) return false;
    }
    await source.createQueryBuilder().insert().into('community_recordings')
      .values(scalarFields({
        evaluation_id: evaluationId,
        author_name: String(user.name || 'Student').slice(0, 160),
      }))
      .orUpdate(['author_name'])
      .updateEntity(false).execute();
  } else {
    await source.getRepository('community_recordings').delete(scalarFields({ evaluation_id: evaluationId }));
  }
  return true;
}

export async function listCommunityScores({ track, taskSlug, questionId, skill = 'speaking', ...page }) {
  const isReading = taskSlug === REORDER_TASK || (skill === 'reading' && taskSlug === DRAG_DROP_TASK);
  const isListeningTyped = skill === 'listening' && taskSlug === TYPED_BLANKS_TASK;
  const isListeningHiw = skill === 'listening' && taskSlug === HIW_TASK;
  const isListeningWfd = skill === 'listening' && taskSlug === WFD_TASK;
  const effectiveSkill = isReading ? 'reading' : isListeningTyped || isListeningHiw || isListeningWfd ? 'listening' : 'speaking';
  const source = await getDataSource('aiEval');
  const rows = await readCommunityScorePage(source, { ...page, track, skill: effectiveSkill, taskSlug, questionId });
  const result = communityPageResult(rows, page);
  result.items = result.items.flatMap(row => {
    const stats = parseJsonColumn(row.breakdown, {}) || {};
    if (isReading || isListeningTyped || isListeningHiw || isListeningWfd) {
      const isReorder = taskSlug === REORDER_TASK;
      const reviewKey = isListeningHiw
        ? 'hiwReview'
        : isListeningWfd
          ? 'dictationReview'
          : isListeningTyped
            ? 'typedBlanksReview'
            : isReorder
              ? 'reorderReview'
              : 'dragDropReview';
      const readReview = isListeningHiw
        ? getHiwReview
        : isListeningWfd
          ? getDictationReview
          : isListeningTyped
            ? getTypedBlanksReview
            : isReorder
              ? getReorderReview
              : getDragDropReview;
      const review = readReview(stats);
      if (!review) return [];
      return [{ id: row.id, author: row.author, overallScore: row.overallScore, createdAt: row.createdAt, taskSlug,
        skill: effectiveSkill, breakdown: { [reviewKey]: review, durationSeconds: stats.durationSeconds } }];
    }
    return [{ ...row, breakdown: {
      waveformBars: stats.waveformBars,
      durationSeconds: stats.durationSeconds,
      detectedTranscript: stats.detectedTranscript,
      speechTokens: stats.speechTokens,
      wordStats: stats.wordStats,
    } }];
  });
  return result;
}

export async function isCommunityRecordingShared(fileUrl, ownerId) {
  const source = await getDataSource('aiEval');
  const shared = await source.createQueryBuilder().select('c.evaluation_id', 'id')
    .from('community_recordings', 'c')
    .innerJoin('ai_evaluations', 'e', 'e.id = c.evaluation_id')
    .where("e.skill = 'speaking' AND e.recording_url = :fileUrl AND e.user_id = :ownerId", { fileUrl, ownerId })
    .andWhere(visibleLearningData('ai_evaluations', 'e'))
    .limit(1).getRawOne();
  return Boolean(shared);
}

export async function countTodayUserAiEvaluations(userId) {
  // Keep today's usage even when its history is hidden by a reset. The grace period outlasts this quota window.
  const source = await getDataSource('aiEval');
  const rows = await source.getRepository('ai_evaluations').createQueryBuilder()
    .select([
      'COUNT(*) AS cnt',
    ])
    .where('user_id = :userId AND model_version NOT LIKE \'deterministic%\' AND created_at >= UTC_DATE()', scalarFields({ userId }))
    .getRawMany();
  return Number(rows?.[0]?.cnt || 0);
}

function toFiniteScoreOrNull(value) {
  if (value == null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export async function saveAiEvaluation(userId, payload, { createdAt } = {}) {
  const source = await getDataSource('aiEval');
  const res = await source.createQueryBuilder().insert().into('ai_evaluations')
    .values(scalarFields({
      user_id: userId,
      source_type: payload.sourceType === 'mock' ? 'mock' : 'practice',
      source_ref_id: String(payload.sourceRefId || 'adhoc').slice(0, 80),
      track: payload.track === 'core' ? 'core' : 'academic',
      skill: payload.skill,
      task_slug: String(payload.taskSlug || 'general').slice(0, 80),
      overall_score: toFiniteScoreOrNull(payload.overallScore) ?? 0,
      content_score: toFiniteScoreOrNull(payload.contentScore),
      pronunciation_score: toFiniteScoreOrNull(payload.pronunciationScore),
      fluency_score: toFiniteScoreOrNull(payload.fluencyScore),
      grammar_score: toFiniteScoreOrNull(payload.grammarScore),
      spelling_score: toFiniteScoreOrNull(payload.spellingScore),
      vocabulary_score: toFiniteScoreOrNull(payload.vocabularyScore),
      recording_url: payload.recordingUrl ? String(payload.recordingUrl).slice(0, 512) : null,
      feedback_summary: payload.feedbackSummary ? String(payload.feedbackSummary) : null,
      breakdown_json: payload.breakdown ? serializeJsonParam(payload.breakdown, null) : null,
      model_version: String(payload.modelVersion || 'ninetypte-v1').slice(0, 48),
      ...(createdAt && { created_at: createdAt }),
    }))
    .updateEntity(false).execute();
  return { evaluationId: res.raw.insertId };
}
