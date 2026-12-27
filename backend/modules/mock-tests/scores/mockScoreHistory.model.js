import { parseJsonColumn } from '../../../shared/jsonUtils.js';
import { MOCK_SKILLS } from '../../../shared/mockTestPlans.js';
import { visibleLearningData } from '../../learning-data/learningDataPolicy.js';

function scoreRows(source, userId) {
  return source.getRepository('mock_sessions').createQueryBuilder('s')
    .leftJoin('mock_score_reports', 'r', `r.id = (SELECT MAX(saved.id) FROM mock_score_reports saved
      WHERE saved.session_id = s.id AND saved.user_id = s.user_id)`)
    .select([
      's.id AS sessionId', 's.blueprint_code AS testId', 's.title AS title', 's.mode AS mode', 's.skill_section AS skillSection',
      's.track AS track', 's.completed_at AS completedAt', 's.elapsed_seconds AS elapsedSeconds',
      's.exam_json IS NOT NULL AS managed', 'r.id AS reportId', 'r.overall_score AS overall',
      'r.speaking_score AS speaking', 'r.writing_score AS writing', 'r.reading_score AS reading', 'r.listening_score AS listening',
    ])
    .where("s.user_id = :userId AND s.status = 'completed' AND s.completed_at IS NOT NULL", { userId })
    .andWhere(visibleLearningData('mock_sessions', 's'));
}

function toScoreSummary({ sessionId, skillSection, track, managed, reportId, pendingJson, mode, ...summary }) {
  const isManaged = Boolean(Number(managed));
  const pending = parseJsonColumn(pendingJson, []) ?? [];
  for (const field of ['overall', 'speaking', 'writing', 'reading', 'listening', 'elapsedSeconds']) {
    if (summary[field] != null) summary[field] = Number(summary[field]);
  }
  return {
    ...summary, id: `${isManaged ? 'managed' : 'saved'}-${sessionId}`, isManaged, isCore: track === 'core',
    trackLabel: track === 'core' ? 'PTE Core' : 'PTE Academic', skill: MOCK_SKILLS[skillSection] ?? 'All',
    mode: mode === 'timed_sectional' ? 'timed' : mode === 'custom' ? 'full' : mode,
    gradingPending: isManaged && (!reportId || pending.length > 0),
  };
}

export async function listSavedMockScores(source, userId, track) {
  const rows = await scoreRows(source, userId)
    .addSelect("CASE WHEN JSON_VALID(r.ai_feedback_json) THEN JSON_EXTRACT(r.ai_feedback_json, '$.pending') END", 'pendingJson')
    .andWhere('s.track = :track AND (s.exam_json IS NOT NULL OR r.id IS NOT NULL)', { track })
    .orderBy('s.completed_at', 'DESC').addOrderBy('s.id', 'DESC').getRawMany();
  return rows.map(toScoreSummary);
}

export async function readSavedMockScore(source, userId, sessionId) {
  const row = await scoreRows(source, userId)
    .addSelect('r.ai_feedback_json', 'feedbackJson')
    .andWhere('s.id = :sessionId AND s.exam_json IS NULL AND r.id IS NOT NULL', { sessionId }).getRawOne();
  if (!row) return null;
  const { feedbackJson, ...summary } = row;
  const feedback = parseJsonColumn(feedbackJson);
  return { ...toScoreSummary(summary), questionResults: Array.isArray(feedback?.questionResults) ? feedback.questionResults : [] };
}
