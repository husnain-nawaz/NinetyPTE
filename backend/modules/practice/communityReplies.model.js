import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { COMMUNITY_DISPLAY_LIMIT, COMMUNITY_PAGE_SIZE, communityPageResult } from '../../shared/communityPages.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';

let ready;
const previewSize = 2;

export function ensureCommunityReplies() {
  ready ??= ensureTables('practice', ['community_replies']).catch(error => { ready = undefined; throw error; });
  return ready;
}

function replyQuery(source, type, topicId, blocked) {
  const query = source.getRepository('community_replies').createQueryBuilder('r')
    .where('r.topic_type = :type AND r.topic_id = :topicId', { type, topicId })
    .andWhere(visibleLearningData('community_replies', 'r'));
  if (blocked.length) query.andWhere('r.user_id NOT IN (:...blocked)', { blocked });
  return query;
}

function replyRows(source, type, topicId, blocked, offset, limit) {
  return replyQuery(source, type, topicId, blocked)
    .leftJoin('community_replies', 'target', `target.id = r.reply_to_id AND ${visibleLearningData('community_replies', 'target')}`)
    .select(['r.id AS id', 'r.user_id AS userId', 'r.user_name AS userName', 'r.answer_text AS answerText',
      'r.created_at AS createdAt', 'target.user_name AS replyToName', 'target.user_id AS targetOwner'])
    .orderBy('r.id', 'ASC').offset(offset).limit(limit);
}

function publicReply({ targetOwner, replyToName, ...row }, blocked) {
  return { ...row, replyToName: blocked.includes(Number(targetOwner)) ? null : replyToName };
}

export async function readCommunityReplyPreviews(type, items, blocked) {
  if (!items.length) return items;
  await ensureCommunityReplies();
  const source = await getDataSource('practice');
  // Each indexed branch stops at three replies, even for very long threads.
  // Send all branches in one round trip, with bindings from the query builder.
  const queries = items.map(item => replyRows(source, type, item.id, blocked, 0, previewSize + 1)
    .addSelect('r.topic_id AS topicId').getQueryAndParameters());
  const sql = queries.map(([query]) => `(${query})`).join(' UNION ALL ');
  const rows = await source.query(`SELECT * FROM (${sql}) previews ORDER BY id`, queries.flatMap(([, params]) => params));
  const byTopic = new Map(items.map(item => [String(item.id), []]));
  for (const { topicId, ...row } of rows) {
    byTopic.get(String(topicId)).push(publicReply(row, blocked));
  }
  return items.map(item => {
    const replies = byTopic.get(String(item.id));
    return { ...item, replies: replies.slice(0, previewSize), hasMoreReplies: replies.length > previewSize };
  });
}

export async function listCommunityReplies(type, topicId, blocked, { offset }) {
  await ensureCommunityReplies();
  const source = await getDataSource('practice');
  const rows = await replyRows(source, type, topicId, blocked, offset, Math.min(COMMUNITY_PAGE_SIZE + 1, COMMUNITY_DISPLAY_LIMIT - offset)).getRawMany();
  return communityPageResult(rows.map(row => publicReply(row, blocked)), { offset });
}

export async function createCommunityReply(user, type, topicId, blocked, { text, replyToId }) {
  await ensureCommunityReplies();
  const source = await getDataSource('practice');
  return source.transaction(async (manager) => {
    if (type === 'forum') {
      const post = await manager.getRepository('community_answers').createQueryBuilder('p').select('p.id')
        .where('p.id = :topicId', { topicId }).andWhere(visibleLearningData('community_answers', 'p'))
        .setLock('pessimistic_write').getOne();
      if (!post) return null;
    }
    if (replyToId !== null) {
      const target = await replyQuery(manager, type, topicId, blocked).select('r.id')
        .andWhere('r.id = :replyToId', { replyToId }).getOne();
      if (!target) return null;
    }
    const saved = await manager.getRepository('community_replies').insert({
      topic_type: type, topic_id: topicId, reply_to_id: replyToId, user_id: user.id,
      user_name: String(user.name || 'Student').slice(0, 120), answer_text: text,
    });
    return { id: saved.identifiers[0].id };
  });
}

export async function deleteCommunityReply(userId, type, topicId, id) {
  await ensureCommunityReplies();
  const source = await getDataSource('practice');
  const deleted = await source.getRepository('community_replies').createQueryBuilder().delete()
    .where('id = :id AND user_id = :userId AND topic_type = :type AND topic_id = :topicId', { id, userId, type, topicId })
    .andWhere(visibleLearningData('community_replies')).execute();
  return deleted.affected > 0;
}
