import { COMMUNITY_DISPLAY_LIMIT, COMMUNITY_PAGE_SIZE, COMMUNITY_SCORE_LOOKBACK } from '../../shared/communityPages.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';

export const COMMUNITY_TIERS = {
  'All Scores': [0, 100], Superior: [79, 100], Proficient: [65, 79], Competent: [50, 65], Vocational: [0, 50],
};

export async function readCommunityScorePage(source, { track, skill, taskSlug, questionId, sort, tier, offset, blocked = [] }) {
  const highest = sort === 'highest';
  const rank = (alias = '') => `${highest ? `${alias}overall_score DESC, ` : ''}${alias}created_at DESC, ${alias}id DESC`;
  const [min, max] = COMMUNITY_TIERS[tier];
  // Keep each attempt and load its feedback only after sorting and paging.
  return source.query(`WITH recent_attempts AS (
    SELECT e.id, e.overall_score, e.created_at
    FROM ai_evaluations e
    WHERE e.track = ? AND e.skill = ? AND e.task_slug = ? AND e.source_ref_id = ? AND e.source_type = 'practice'
      AND e.community_score_state = 'listed'
      AND ${visibleLearningData('ai_evaluations', 'e')}
      ${blocked.length ? `AND e.user_id NOT IN (${blocked.map(() => '?').join(', ')})` : ''}
    ORDER BY e.created_at DESC, e.id DESC LIMIT ${COMMUNITY_SCORE_LOOKBACK}
  ), shortlist AS (
    SELECT id, overall_score, created_at FROM recent_attempts ORDER BY ${rank()} LIMIT ${COMMUNITY_DISPLAY_LIMIT}
  ), page_scores AS (
    SELECT id, overall_score, created_at FROM shortlist WHERE overall_score >= ? AND overall_score < ? ORDER BY ${rank()} LIMIT ? OFFSET ?
  )
    SELECT e.id, e.user_id AS userId, c.evaluation_id IS NOT NULL AS responseShared,
      e.overall_score AS overallScore, e.content_score AS contentScore,
      e.pronunciation_score AS pronunciationScore, e.fluency_score AS fluencyScore,
      e.grammar_score AS grammarScore, e.spelling_score AS spellingScore, e.vocabulary_score AS vocabularyScore,
      e.recording_url AS recordingUrl, e.feedback_summary AS feedbackSummary,
      e.breakdown_json AS breakdown, e.created_at AS createdAt
    FROM page_scores p JOIN ai_evaluations e ON e.id = p.id LEFT JOIN community_recordings c ON c.evaluation_id = p.id
    ORDER BY ${rank('p.')}`,
  [track, skill, taskSlug, questionId, ...blocked, min, max, Math.min(COMMUNITY_PAGE_SIZE + 1, COMMUNITY_DISPLAY_LIMIT - offset), offset]);
}
