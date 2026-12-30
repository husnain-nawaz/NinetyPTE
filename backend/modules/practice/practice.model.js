import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { ensureVoicePitchResultsTable } from './voicePitch.model.js';
import { ensureQuestionAppearanceTable } from './questionAppearances.model.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';
import { COMMUNITY_DISPLAY_LIMIT, COMMUNITY_PAGE_SIZE, communityPageResult } from '../../shared/communityPages.js';
import { ensureCommunityReplies, readCommunityReplyPreviews } from './communityReplies.model.js';

/**
 * Ensures Practice Arena attempts, notes, community answers, and issue reports exist in `u340392193_npte_practice`.
 */
export async function ensurePracticeTables() {
  await ensureTables('practice', ['practice_attempts', 'practice_notes', 'community_answers', 'question_issue_reports']);
  await ensureVoicePitchResultsTable();
  await ensureQuestionAppearanceTable();
}

export async function listPracticeAttempts(userId, skill) {
  const source = await getDataSource('practice');
  const query = source.getRepository('practice_attempts').createQueryBuilder()
    .select([
      'id', 'track', 'skill',
      'task_slug AS taskSlug', 'question_code AS questionCode', 'response_text AS responseText',
      'audio_media_id AS audioMediaId', 'duration_seconds AS durationSeconds', 'score_obtained AS scoreObtained',
      'score_max AS scoreMax', 'is_ai_scored AS isAiScored', 'created_at AS createdAt',
    ])
    .where('user_id = :userId', scalarFields({ userId }))
    .andWhere(visibleLearningData('practice_attempts'))
    .orderBy('id', 'DESC')
    .limit(100);
  if (skill) query.andWhere('skill = :skill', scalarFields({ skill }));
  const rows = await query.getRawMany();
  return rows.map((row) => ({ ...row, isAiScored: Boolean(row.isAiScored) }));
}

export async function savePracticeAttempt(userId, payload, { createdAt } = {}) {
  const source = await getDataSource('practice');
  const res = await source.createQueryBuilder().insert().into('practice_attempts')
    .values(scalarFields({
      user_id: userId,
      track: payload.track || 'academic',
      skill: payload.skill,
      task_slug: payload.taskSlug,
      question_code: payload.questionCode,
      response_text: payload.responseText || null,
      audio_media_id: payload.audioMediaId || null,
      duration_seconds: Number(payload.durationSeconds) || 0,
      score_obtained: Number(payload.scoreObtained) || 0,
      score_max: Number(payload.scoreMax) || 90,
      is_ai_scored: payload.isAiScored === false ? 0 : 1,
      ...(createdAt && { created_at: createdAt }),
    }))
    .updateEntity(false).execute();
  return { attemptId: res.raw.insertId };
}

export async function listCommunityAnswers(questionCode, { offset }) {
  const [source, blocked] = await Promise.all([getDataSource('practice'), listBlockedLearningOwners()]);
  const query = source.getRepository('community_answers').createQueryBuilder()
    .select([
      'id', 'user_id AS userId', 'user_name AS userName',
      'question_code AS questionCode', 'answer_text AS answerText', 'likes_count AS likesCount',
      'created_at AS createdAt', 'category',
    ])
    .where('question_code = :questionCode', scalarFields({ questionCode }))
    .andWhere(visibleLearningData('community_answers'))
    .orderBy('created_at', 'DESC')
    .addOrderBy('id', 'DESC')
    .offset(offset)
    .limit(Math.min(COMMUNITY_PAGE_SIZE + 1, COMMUNITY_DISPLAY_LIMIT - offset));
  if (blocked.length) query.andWhere('user_id NOT IN (:...blocked)', { blocked });
  const rows = await query.getRawMany();
  const page = communityPageResult(rows, { offset });
  return { ...page, items: await readCommunityReplyPreviews('forum', page.items, blocked) };
}

export async function isVisibleForumPost(questionCode, id, blocked) {
  await ensurePracticeTables();
  const source = await getDataSource('practice');
  const post = await source.getRepository('community_answers').createQueryBuilder('p').select('p.user_id')
    .where('p.id = :id AND p.question_code = :questionCode', { id, questionCode })
    .andWhere(visibleLearningData('community_answers', 'p')).getOne();
  return Boolean(post && !blocked.includes(Number(post.user_id)));
}

export async function createCommunityAnswer(user, questionCode, answerText, category) {
  const source = await getDataSource('practice');
  const res = await source.createQueryBuilder().insert().into('community_answers')
    .values(scalarFields({
      user_id: user.id,
      user_name: user.name || 'NinetyPTE Student',
      question_code: questionCode,
      answer_text: answerText,
      category,
    }))
    .updateEntity(false).execute();
  return { id: res.raw.insertId };
}

export async function deleteCommunityAnswer(userId, questionCode, id) {
  await ensureCommunityReplies();
  const source = await getDataSource('practice');
  return source.transaction(async (manager) => {
    const result = await manager.createQueryBuilder().delete().from('community_answers')
      .where('id = :id AND user_id = :userId AND question_code = :questionCode', { id, userId, questionCode })
      .andWhere(visibleLearningData('community_answers')).execute();
    if (!result.affected) return false;
    await manager.getRepository('community_replies').delete({ topic_type: 'forum', topic_id: id });
    return true;
  });
}
