import { scalarFields } from '../../database/parameters.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

/**
 * Ensures Mock Catalog tables (`u340392193_NinetyPteMock`) and Student Mock Attempt tables (`u340392193_npte_mocks`).
 */
export async function ensureMockTestTables() {
  await ensureTables('mockCatalog', ['mock_blueprints']);
  await ensureTables('mocks', ['mock_sessions', 'mock_score_reports', 'mock_issue_reports']);
}

export async function listMockBlueprints(track) {
  const source = await getDataSource('mockCatalog');
  const query = source.getRepository('mock_blueprints').createQueryBuilder()
    .select([
      'id', 'blueprint_code AS blueprintCode', 'track',
      'mode', 'skill_section AS skillSection', 'title',
      'duration_minutes AS durationMinutes', 'question_count AS questionCount', 'sections_json AS sections',
      'is_free AS isFree', 'created_at AS createdAt',
    ])
    .where('is_active = 1 AND blueprint_code NOT LIKE :managed', { managed: 'apex-mock-%' })
    .orderBy('id', 'ASC');
  if (track === 'academic' || track === 'core') query.andWhere('track = :track', { track });
  const rows = await query.getRawMany();
  return rows.map((row) => ({
    ...row,
    isFree: Boolean(row.isFree),
    sections: parseJsonColumn(row.sections, []),
  }));
}

export async function saveMockBlueprint(bp) {
  const source = await getDataSource('mockCatalog');
  await source.createQueryBuilder().insert().into('mock_blueprints')
    .values(scalarFields({
      blueprint_code: bp.blueprintCode,
      track: bp.track || 'academic',
      mode: bp.mode || 'full',
      skill_section: bp.skillSection || 'all',
      title: bp.title,
      duration_minutes: Number(bp.durationMinutes) || 120,
      question_count: Number(bp.questionCount) || 0,
      sections_json: serializeJsonParam(bp.sections, []),
      is_free: bp.isFree ? 1 : 0,
    }))
    .orUpdate(['title', 'duration_minutes', 'question_count', 'sections_json', 'is_free'])
    .updateEntity(false).execute();
  return { blueprintCode: bp.blueprintCode };
}

export async function listUserMockAttempts(userId, track) {
  const source = await getDataSource('mocks');
  const query = source.createQueryBuilder()
    .select([
      's.id AS id', 's.blueprint_code AS blueprintCode', 's.track AS track',
      's.mode AS mode', 's.skill_section AS skillSection', 's.title AS title',
      's.status AS status', 's.elapsed_seconds AS elapsedSeconds', 's.answers_json AS answers',
      's.started_at AS startedAt', 's.completed_at AS completedAt', 'r.overall_score AS overallScore',
      'r.speaking_score AS speakingScore', 'r.writing_score AS writingScore', 'r.reading_score AS readingScore',
      'r.listening_score AS listeningScore', 'r.enabling_skills_json AS enablingSkills', 'r.ai_feedback_json AS aiFeedback',
    ])
    .from('mock_sessions', 's')
    .leftJoin('mock_score_reports', 'r', 'r.session_id = s.id')
    .where('s.user_id = :userId', scalarFields({ userId }))
    .andWhere(visibleLearningData('mock_sessions', 's'))
    .orderBy('s.id', 'DESC')
    .limit(100);
  if (track === 'academic' || track === 'core') query.andWhere('s.track = :track', { track });
  const rows = await query.getRawMany();
  return rows.map((row) => ({
    ...row,
    answers: parseJsonColumn(row.answers, {}),
    enablingSkills: parseJsonColumn(row.enablingSkills, null),
    aiFeedback: parseJsonColumn(row.aiFeedback, null),
  }));
}

export async function createUserMockAttempt(userId, payload) {
  const source = await getDataSource('mocks');
  return source.transaction(async manager => {
    const inserted = await manager.createQueryBuilder().insert().into('mock_sessions')
      .values(scalarFields({
        user_id: userId,
        blueprint_code: payload.blueprintCode || `custom-${Date.now()}`,
        track: payload.track || 'academic',
        mode: payload.mode || 'full',
        skill_section: payload.skillSection || 'all',
        title: payload.title || 'Mock Test',
        status: payload.status || 'completed',
        elapsed_seconds: Number(payload.elapsedSeconds) || 0,
        answers_json: serializeJsonParam(payload.answers, {}),
        completed_at: payload.status === 'in_progress' ? null : new Date(),
      }))
      .updateEntity(false).execute();

    if (payload.scores) {
      await manager.createQueryBuilder().insert().into('mock_score_reports')
        .values(scalarFields({
          session_id: inserted.raw.insertId,
          user_id: userId,
          overall_score: Number(payload.scores.overall) || 0,
          speaking_score: payload.scores.speaking ?? null,
          writing_score: payload.scores.writing ?? null,
          reading_score: payload.scores.reading ?? null,
          listening_score: payload.scores.listening ?? null,
          enabling_skills_json: serializeJsonParam(payload.enablingSkills, null),
          ai_feedback_json: serializeJsonParam(payload.aiFeedback, null),
        }))
        .updateEntity(false).execute();
    }

    return { sessionId: inserted.raw.insertId };
  });
}

export async function deleteUserMockAttempt(userId, sessionId) {
  const source = await getDataSource('mocks');
  const result = await source.createQueryBuilder().delete().from('mock_sessions')
    .where('id = :sessionId AND user_id = :userId', { sessionId, userId })
    .andWhere(visibleLearningData('mock_sessions')).execute();
  return result.affected > 0;
}

export async function submitMockIssueReport(userId, payload) {
  const source = await getDataSource('mocks');
  const res = await source.createQueryBuilder().insert().into('mock_issue_reports')
    .values(scalarFields({
      user_id: userId,
      session_id: payload.sessionId || null,
      blueprint_code: payload.blueprintCode || 'general',
      issue_category: payload.issueCategory || 'other',
      description: payload.description,
    }))
    .updateEntity(false).execute();
  return { reportId: res.raw.insertId };
}
