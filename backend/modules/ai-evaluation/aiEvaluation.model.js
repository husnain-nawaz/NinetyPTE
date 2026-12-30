import { In, IsNull } from 'typeorm';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { getReorderReview, REORDER_TASK } from '../question-bank/reorderParagraphs.js';
import { DRAG_DROP_TASK, getDragDropReview } from '../question-bank/dragDropBlanks.js';
import { getTypedBlanksReview, TYPED_BLANKS_TASK } from '../question-bank/typedBlanks.js';
import { getHiwReview, HIW_TASK } from '../question-bank/highlightIncorrect.js';
import { getDictationReview, WFD_TASK } from '../question-bank/writeFromDictation.js';
import { getScoringRule, scoringSkillNames } from '../../shared/scoring/index.js';
import { isMcqTask } from '../question-bank/mcqOptions.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';
import { communityPageResult } from '../../shared/communityPages.js';
import { readCommunityScorePage } from './communityScoreList.js';
import { getVoiceAssetOwners } from '../media/media.model.js';
import { User } from '../auth/user.entity.js';
import { accountDisplayName } from '../auth/auth.model.js';
import { readCommunityReplyPreviews } from '../practice/communityReplies.model.js';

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
      'e.id AS id', 'e.community_score_state AS communityScoreState', 'source_type AS sourceType',
      'source_ref_id AS sourceRefId', 'track', 'skill',
      'task_slug AS taskSlug', 'overall_score AS overallScore', 'content_score AS contentScore',
      'pronunciation_score AS pronunciationScore', 'fluency_score AS fluencyScore', 'grammar_score AS grammarScore',
      'spelling_score AS spellingScore', 'vocabulary_score AS vocabularyScore', 'recording_url AS recordingUrl',
      'feedback_summary AS feedbackSummary', 'breakdown_json AS breakdown', 'model_version AS modelVersion',
      'created_at AS createdAt',
    ])
    .from('ai_evaluations', 'e')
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

const communityReviews = {
  [`reading/${REORDER_TASK}`]: ['reorderReview', getReorderReview],
  [`reading/${DRAG_DROP_TASK}`]: ['dragDropReview', getDragDropReview],
  [`listening/${TYPED_BLANKS_TASK}`]: ['typedBlanksReview', getTypedBlanksReview],
  [`listening/${HIW_TASK}`]: ['hiwReview', getHiwReview],
  [`listening/${WFD_TASK}`]: ['dictationReview', getDictationReview],
};

function communityReview(skill, taskSlug, stats) {
  const [key, readReview] = communityReviews[`${skill}/${taskSlug}`] ?? [];
  if (readReview) return [key, readReview(stats)];
  if (isMcqTask(taskSlug)) return ['mcqReview', stats.mcqReview];
  if (taskSlug === 'reading-writing-fill-in-the-blanks') return ['dropdownReview', stats.dropdownReview];
  if (skill === 'writing' || taskSlug === 'summarize-spoken-text') return ['writing', stats.writing];
  return [];
}

function communityAttempt(source, id) {
  return source.getRepository('ai_evaluations').createQueryBuilder('e')
    .where("e.id = :id AND e.source_type = 'practice'", { id })
    .andWhere(visibleLearningData('ai_evaluations', 'e'));
}

export async function isVisibleCommunityScore(id, blocked) {
  await ensureAiEvaluationTables();
  const source = await getDataSource('aiEval');
  const row = await communityAttempt(source, id).select(['e.id', 'e.user_id', 'e.track', 'e.skill', 'e.task_slug'])
    .andWhere("e.community_score_state = 'listed'").getOne();
  return Boolean(row && !blocked.includes(Number(row.user_id)) && getScoringRule(row.track, row.skill, row.task_slug));
}

export async function setCommunityScoreShared(user, evaluationId, shared) {
  const source = await getDataSource('aiEval');
  const attempt = await communityAttempt(source, evaluationId)
    .select(['e.track', 'e.skill', 'e.task_slug', 'e.community_score_state'])
    .andWhere('e.user_id = :userId', { userId: user.id }).getOne();
  if (!attempt || attempt.community_score_state === 'private' || !getScoringRule(attempt.track, attempt.skill, attempt.task_slug)) return false;
  await source.getRepository('ai_evaluations').update({ id: evaluationId, user_id: user.id },
    { community_score_state: shared ? 'listed' : 'hidden' });
  return { visible: shared };
}

function scoreCards(review, skill, overallScore, rule) {
  const skillLabel = skill[0].toUpperCase() + skill.slice(1);
  const blankResponses = Array.isArray(review?.responses) ? review.responses : null;
  const score = review?.score ?? (blankResponses?.length ? blankResponses.filter(({ selected, answer }) => selected === answer).length : Math.round(Number(overallScore) || 0));
  const max = review?.max ?? (blankResponses?.length || 90);
  const labels = blankResponses ? rule.skills.map(code => scoringSkillNames[code]) : [skillLabel];
  const cards = Array.isArray(review?.scoreCards) ? review.scoreCards : labels.map(label => ({ label, score, max }));
  return cards
    .filter(card => Object.values(scoringSkillNames).includes(card?.label) && Number.isFinite(card.score) && Number.isFinite(card.max) && card.max > 0)
    .map(({ label, score, max }) => ({ label, score, max }));
}

function publicAnswerKey(key, review) {
  if (!review) return undefined;
  if (key === 'dictationReview') return { correctSentence: review.correctSentence };
  if (key === 'reorderReview') return { promptItems: review.promptItems, correctOrder: review.correctOrder };
  if (key === 'hiwReview') return { questionSegments: review.questionSegments, correctList: review.correctList };
  if (key === 'mcqReview') return { correctIds: review.correctIds };
  if (Array.isArray(review.responses)) return { questionPassage: review.passage, correctList: review.responses.map(({ answer }) => answer) };
  return undefined;
}

export function buildCommunityScore(row, author, { track, skill, taskSlug, viewerId, rule, voiceOwners }) {
  const stats = parseJsonColumn(row.breakdown, {}) || {};
  const [reviewKey, review] = communityReview(skill, taskSlug, stats);
  const own = Number(viewerId) === Number(row.userId);
  // Listing is per attempt. Response privacy always follows the author's current account setting.
  const responsePrivate = !own && author.audioPrivacy === true;
  const isSpeaking = skill === 'speaking';
  const recordingVisible = own || (isSpeaking && !responsePrivate && voiceOwners?.get(row.recordingUrl) === author.id);
  const durationSeconds = stats.writing?.durationSeconds ?? stats.durationSeconds;
  const breakdown = own ? stats : {
    scoredSkills: rule.skills,
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : undefined,
    ...(Number.isFinite(stats.writtenSummary?.readingScore) && { writtenSummary: { readingScore: stats.writtenSummary.readingScore } }),
  };
  if (!own && !responsePrivate) {
    if (isSpeaking) {
      Object.assign(breakdown, {
        detectedTranscript: stats.detectedTranscript, waveformBars: stats.waveformBars, speechTokens: stats.speechTokens,
        wordStats: stats.wordStats, comparisonMode: stats.comparisonMode,
      });
    } else if (review) {
      breakdown[reviewKey] = review;
    }
    breakdown.rubricTraits = stats.rubricTraits ?? stats.writtenSummary?.traits ?? stats.spokenSummary?.traits;
  }
  return {
    id: row.id, author: accountDisplayName(author), overallScore: row.overallScore, createdAt: row.createdAt, track, taskSlug, skill,
    contentScore: row.contentScore, pronunciationScore: row.pronunciationScore, fluencyScore: row.fluencyScore,
    grammarScore: row.grammarScore, spellingScore: row.spellingScore, vocabularyScore: row.vocabularyScore,
    feedbackSummary: responsePrivate ? undefined : row.feedbackSummary,
    recordingUrl: recordingVisible ? row.recordingUrl : undefined,
    communityResponsePrivate: responsePrivate, communityScoreCards: scoreCards(review, skill, row.overallScore, rule),
    communityAnswerKey: responsePrivate ? publicAnswerKey(reviewKey, review) : undefined, breakdown,
  };
}

export async function listCommunityScores({ track, taskSlug, questionId, viewerId, skill, ...page }) {
  skill ??= ['speaking', 'writing', 'reading', 'listening'].find(candidate => getScoringRule(track, candidate, taskSlug));
  const rule = getScoringRule(track, skill, taskSlug);
  if (!rule) return { items: [], nextOffset: null };
  const [source, blocked] = await Promise.all([getDataSource('aiEval'), listBlockedLearningOwners()]);
  const rows = await readCommunityScorePage(source, { ...page, track, skill, taskSlug, questionId, blocked });
  const result = communityPageResult(rows, page);
  if (!result.items.length) return result;
  const auth = await getDataSource('auth');
  const [authors, rowsWithReplies] = await Promise.all([
    auth.getRepository(User).find({ select: { id: true, name: true, role: true, audioPrivacy: true },
      where: { id: In(result.items.map(row => Number(row.userId))), deletedAt: IsNull() } }),
    page.evaluationId ? result.items : readCommunityReplyPreviews('score', result.items, blocked),
  ]);
  const accounts = new Map(authors.map(account => [account.id, account]));
  const recordings = skill === 'speaking' ? result.items.filter(row => {
    const author = accounts.get(Number(row.userId));
    return author && author.id !== Number(viewerId) && author.audioPrivacy !== true;
  }).map(row => row.recordingUrl) : [];
  const voiceOwners = await getVoiceAssetOwners(recordings, { forCommunity: true });
  const items = rowsWithReplies.flatMap(row => {
    const author = accounts.get(Number(row.userId));
    if (!author) return [];
    const score = buildCommunityScore(row, author, { track, skill, taskSlug, viewerId, rule, voiceOwners });
    return page.evaluationId ? score : { ...score, replies: row.replies, hasMoreReplies: row.hasMoreReplies };
  });
  return { ...result, items };
}

export async function isCommunityRecordingShared(fileUrl, ownerId) {
  const auth = await getDataSource('auth');
  const owner = await auth.getRepository(User).findOne({
    where: { id: ownerId, deletedAt: IsNull() }, select: { id: true, audioPrivacy: true },
  });
  if (!owner || owner.audioPrivacy === true) return false;
  const source = await getDataSource('aiEval');
  const shared = await source.getRepository('ai_evaluations').createQueryBuilder('e').select('e.id', 'id')
    .where("e.source_type = 'practice' AND e.skill = 'speaking' AND e.community_score_state = 'listed' AND e.recording_url = :fileUrl AND e.user_id = :ownerId", { fileUrl, ownerId })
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

export async function saveAiEvaluation(userId, payload, { createdAt, listInCommunity = false } = {}) {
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
      community_score_state: listInCommunity ? 'listed' : 'private',
      feedback_summary: payload.feedbackSummary ? String(payload.feedbackSummary) : null,
      breakdown_json: payload.breakdown ? serializeJsonParam(payload.breakdown, null) : null,
      model_version: String(payload.modelVersion || 'ninetypte-v1').slice(0, 48),
      ...(createdAt && { created_at: createdAt }),
    }))
    .updateEntity(false).execute();
  return { evaluationId: res.raw.insertId };
}
