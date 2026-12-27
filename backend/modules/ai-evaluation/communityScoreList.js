import { COMMUNITY_DISPLAY_LIMIT, COMMUNITY_PAGE_SIZE, COMMUNITY_SCORE_LOOKBACK } from '../../shared/communityPages.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';

export const COMMUNITY_TIERS = {
  'All Scores': [0, 100], Superior: [79, 100], Proficient: [65, 79], Competent: [50, 65], Vocational: [0, 50],
};

export async function readCommunityScorePage(source, { track, skill, taskSlug, questionId, sort, tier, offset }) {
  const highest = sort === 'highest';
  const rank = highest ? 'overall_score DESC, created_at DESC, id DESC' : 'created_at DESC, id DESC';
  const [min, max] = COMMUNITY_TIERS[tier];
  const blocked = await listBlockedLearningOwners();
  // Bound the scan before ranking students and load large feedback only for this page.
  return source.query(`WITH recent_attempts AS (
    SELECT e.id, e.user_id, e.overall_score, e.created_at
    FROM ai_evaluations e
    WHERE e.track = ? AND e.skill = ? AND e.task_slug = ? AND e.source_ref_id = ? AND e.source_type = 'practice'
      AND ${visibleLearningData('ai_evaluations', 'e')}
      ${blocked.length ? `AND e.user_id NOT IN (${blocked.map(() => '?').join(', ')})` : ''}
    ORDER BY e.created_at DESC, e.id DESC LIMIT ${COMMUNITY_SCORE_LOOKBACK}
  ), by_student AS (
    SELECT a.id, a.overall_score, a.created_at, ROW_NUMBER() OVER (PARTITION BY a.user_id ORDER BY ${rank}) AS position
    FROM recent_attempts a INNER JOIN community_recordings c ON c.evaluation_id = a.id
  ), shortlist AS (
    SELECT id, overall_score, created_at FROM by_student WHERE position = 1 ORDER BY ${rank} LIMIT ${COMMUNITY_DISPLAY_LIMIT}
  ), page_scores AS (
    SELECT id, overall_score, created_at FROM shortlist WHERE overall_score >= ? AND overall_score < ? ORDER BY ${rank} LIMIT ? OFFSET ?
  )
    SELECT e.id, c.author_name AS author, e.overall_score AS overallScore, e.content_score AS contentScore,
      e.pronunciation_score AS pronunciationScore, e.fluency_score AS fluencyScore, e.recording_url AS recordingUrl,
      e.breakdown_json AS breakdown, e.created_at AS createdAt
    FROM page_scores p JOIN ai_evaluations e ON e.id = p.id JOIN community_recordings c ON c.evaluation_id = p.id
    ORDER BY ${highest ? 'p.overall_score DESC, ' : ''}p.created_at DESC, p.id DESC`,
  [track, skill, taskSlug, questionId, ...blocked, min, max, Math.min(COMMUNITY_PAGE_SIZE + 1, COMMUNITY_DISPLAY_LIMIT - offset), offset]);
}
