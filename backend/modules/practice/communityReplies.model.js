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

async function replyRows(source, type, topicId, blocked, offset, limit) {
  const rows = await replyQuery(source, type, topicId, blocked)
    .leftJoin('community_replies', 'target', `target.id = r.reply_to_id AND ${visibleLearningData('community_replies', 'target')}`)
    .select(['r.id AS id', 'r.user_id AS userId', 'r.user_name AS userName', 'r.answer_text AS answerText',
      'r.created_at AS createdAt', 'target.user_name AS replyToName', 'target.user_id AS targetOwner'])
    .orderBy('r.id', 'ASC').offset(offset).limit(limit).getRawMany();
  return rows.map(({ targetOwner, replyToName, ...row }) => ({ ...row, replyToName: blocked.includes(Number(targetOwner)) ? null : replyToName }));
}

export async function readCommunityReplyPreviews(type, items, blocked) {
  if (!items.length) return items;
  await ensureCommunityReplies();
  const source = await getDataSource('practice');
  return Promise.all(items.map(async (item) => {
    const replies = await replyRows(source, type, item.id, blocked, 0, previewSize + 1);
    return { ...item, replies: replies.slice(0, previewSize), hasMoreReplies: replies.length > previewSize };
  }));
}

export async function listCommunityReplies(type, topicId, blocked, { offset }) {
  await ensureCommunityReplies();
  const source = await getDataSource('practice');
  const rows = await replyRows(source, type, topicId, blocked, offset, Math.min(COMMUNITY_PAGE_SIZE + 1, COMMUNITY_DISPLAY_LIMIT - offset));
  return communityPageResult(rows, { offset });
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
