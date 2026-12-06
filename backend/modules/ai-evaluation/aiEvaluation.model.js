import { getDatabase, getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

const getAiPool = () => getDatabase('aiEval');
const getAdminPool = () => getDatabase('admin');
let aiTablesReadyPromise = null;

/**
 * Ensures AI scoring & feedback table (`u340392193_npte_ai_eval`) and private admin AI key store (`u340392193_npte_admin`) exist.
 */
export function ensureAiEvaluationTables() {
  if (!aiTablesReadyPromise) {
    aiTablesReadyPromise = (async () => {
      const pool = getAiPool();
      await pool.run(`
        CREATE TABLE IF NOT EXISTS ai_evaluations (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          user_id INT UNSIGNED NOT NULL,
          source_type ENUM('practice', 'mock') NOT NULL DEFAULT 'practice',
          source_ref_id VARCHAR(80) NOT NULL,
          track ENUM('academic', 'core') NOT NULL DEFAULT 'academic',
          skill ENUM('speaking', 'writing', 'reading', 'listening') NOT NULL,
          task_slug VARCHAR(80) NOT NULL,
          overall_score DECIMAL(5,2) NOT NULL DEFAULT 0,
          content_score DECIMAL(5,2) NULL,
          pronunciation_score DECIMAL(5,2) NULL,
          fluency_score DECIMAL(5,2) NULL,
          grammar_score DECIMAL(5,2) NULL,
          spelling_score DECIMAL(5,2) NULL,
          vocabulary_score DECIMAL(5,2) NULL,
          recording_url VARCHAR(512) NULL,
          feedback_summary TEXT NULL,
          breakdown_json LONGTEXT NULL,
          model_version VARCHAR(48) NOT NULL DEFAULT 'ninetypte-v1',
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          KEY idx_ai_eval_user (user_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      const [recCols] = await pool.run("SHOW COLUMNS FROM ai_evaluations LIKE 'recording_url'");
      if (!recCols.length) {
        await pool.run('ALTER TABLE ai_evaluations ADD COLUMN recording_url VARCHAR(512) NULL AFTER vocabulary_score');
      }

      await pool.run(`
        CREATE TABLE IF NOT EXISTS community_recordings (
          evaluation_id INT UNSIGNED PRIMARY KEY,
          author_name VARCHAR(160) NOT NULL,
          CONSTRAINT fk_community_evaluation FOREIGN KEY (evaluation_id)
            REFERENCES ai_evaluations(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      const adminPool = getAdminPool();
      await adminPool.run(`
        CREATE TABLE IF NOT EXISTS admin_ai_config (
          id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
          gemini_api_key VARCHAR(255) NULL,
          gemini_model VARCHAR(80) NULL,
          free_daily_limit INT UNSIGNED NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    })().catch((err) => {
      aiTablesReadyPromise = null;
      throw err;
    });
  }
  return aiTablesReadyPromise;
}

export async function getPrivateAiConfig() {
  try {
    const adminPool = getAdminPool();
    const [rows] = await adminPool.run(
      `SELECT gemini_api_key AS geminiApiKey, gemini_model AS geminiModel, free_daily_limit AS freeDailyLimit
       FROM admin_ai_config WHERE id = 1 LIMIT 1`
    );
    return rows?.[0] || null;
  } catch {
    return null;
  }
}

export async function savePrivateAiConfig({ geminiApiKey, geminiModel, freeDailyLimit }) {
  await ensureAiEvaluationTables();
  const adminPool = getAdminPool();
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

  await adminPool.run(
    `INSERT INTO admin_ai_config (id, gemini_api_key, gemini_model, free_daily_limit)
     VALUES (1, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       gemini_api_key = VALUES(gemini_api_key),
       gemini_model = VALUES(gemini_model),
       free_daily_limit = VALUES(free_daily_limit)`,
    [nextKey, nextModel, nextLimit]
  );

  return getPrivateAiConfig();
}

export async function listUserAiEvaluations(userId, { track, skill, taskSlug } = {}) {
  const pool = getAiPool();
  const scoped = [track, skill, taskSlug].every(value => typeof value === 'string' && value.length > 0);
  const [rows] = await pool.run(
    `SELECT id, EXISTS(SELECT 1 FROM community_recordings c WHERE c.evaluation_id = ai_evaluations.id) AS communityShared,
            source_type AS sourceType, source_ref_id AS sourceRefId, track, skill,
            task_slug AS taskSlug, overall_score AS overallScore, content_score AS contentScore,
            pronunciation_score AS pronunciationScore, fluency_score AS fluencyScore,
            grammar_score AS grammarScore, spelling_score AS spellingScore,
            vocabulary_score AS vocabularyScore, recording_url AS recordingUrl,
            feedback_summary AS feedbackSummary,
            breakdown_json AS breakdown, model_version AS modelVersion, created_at AS createdAt
     FROM ai_evaluations WHERE user_id = ?
     ${scoped ? "AND track = ? AND skill = ? AND task_slug = ? AND source_type = 'practice'" : ''}
     ORDER BY id DESC ${scoped ? '' : 'LIMIT 100'}`,
    scoped ? [userId, track, skill, taskSlug] : [userId]
  );
  return rows.map((row) => ({ ...row, breakdown: parseJsonColumn(row.breakdown, null) }));
}

export async function setCommunityRecording(user, evaluationId, shared) {
  const pool = getAiPool();
  const [rows] = await pool.run(
    `SELECT recording_url AS url FROM ai_evaluations
     WHERE id = ? AND user_id = ? AND source_type = 'practice' AND skill = 'speaking'`,
    [evaluationId, user.id]
  );
  if (!rows.length) return false;
  if (shared) {
    const key = /^\/api\/media\/voice\/voice_(\d+)_[a-f0-9]{20}$/.exec(rows[0].url);
    if (!key || key[1] !== String(user.id)) return false;
    await pool.run(
      `INSERT INTO community_recordings (evaluation_id, author_name) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE author_name = VALUES(author_name)`,
      [evaluationId, String(user.name || 'Student').slice(0, 160)]
    );
  } else {
    await pool.run('DELETE FROM community_recordings WHERE evaluation_id = ?', [evaluationId]);
  }
  return true;
}

export async function listCommunityRecordings(track, taskSlug, questionId) {
  const [rows] = await getAiPool().run(
    `SELECT e.id, c.author_name AS author, e.overall_score AS overallScore,
            e.content_score AS contentScore, e.pronunciation_score AS pronunciationScore,
            e.fluency_score AS fluencyScore, e.recording_url AS recordingUrl,
            e.breakdown_json AS breakdown, e.created_at AS createdAt
     FROM community_recordings c JOIN ai_evaluations e ON e.id = c.evaluation_id
     WHERE e.source_type = 'practice' AND e.skill = 'speaking' AND e.track = ?
       AND e.task_slug = ? AND e.source_ref_id = ?
     ORDER BY e.id DESC LIMIT 100`,
    [track, taskSlug, questionId]
  );
  return rows.map(row => {
    const stats = parseJsonColumn(row.breakdown, {}) || {};
    return { ...row, breakdown: {
      waveformBars: stats.waveformBars,
      durationSeconds: stats.durationSeconds,
      detectedTranscript: stats.detectedTranscript,
      speechTokens: stats.speechTokens,
      wordStats: stats.wordStats,
    } };
  });
}

export async function isCommunityRecordingShared(fileUrl, ownerId) {
  const source = await getDataSource('aiEval');
  const shared = await source.createQueryBuilder().select('c.evaluation_id', 'id')
    .from('community_recordings', 'c')
    .innerJoin('ai_evaluations', 'e', 'e.id = c.evaluation_id')
    .where('e.recording_url = :fileUrl AND e.user_id = :ownerId', { fileUrl, ownerId })
    .limit(1).getRawOne();
  return Boolean(shared);
}

export async function countTodayUserAiEvaluations(userId) {
  const pool = getAiPool();
  const [rows] = await pool.run(
    `SELECT COUNT(*) AS cnt
     FROM ai_evaluations
     WHERE user_id = ?
       AND model_version NOT LIKE 'deterministic%'
       AND created_at >= UTC_DATE()`,
    [userId]
  );
  return Number(rows?.[0]?.cnt || 0);
}

function toFiniteScoreOrNull(value) {
  if (value == null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export async function saveAiEvaluation(userId, payload) {
  const pool = getAiPool();
  const [res] = await pool.run(
    `INSERT INTO ai_evaluations (user_id, source_type, source_ref_id, track, skill, task_slug, overall_score, content_score, pronunciation_score, fluency_score, grammar_score, spelling_score, vocabulary_score, recording_url, feedback_summary, breakdown_json, model_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      payload.sourceType === 'mock' ? 'mock' : 'practice',
      String(payload.sourceRefId || 'adhoc').slice(0, 80),
      payload.track === 'core' ? 'core' : 'academic',
      payload.skill,
      String(payload.taskSlug || 'general').slice(0, 80),
      toFiniteScoreOrNull(payload.overallScore) ?? 0,
      toFiniteScoreOrNull(payload.contentScore),
      toFiniteScoreOrNull(payload.pronunciationScore),
      toFiniteScoreOrNull(payload.fluencyScore),
      toFiniteScoreOrNull(payload.grammarScore),
      toFiniteScoreOrNull(payload.spellingScore),
      toFiniteScoreOrNull(payload.vocabularyScore),
      payload.recordingUrl ? String(payload.recordingUrl).slice(0, 512) : null,
      payload.feedbackSummary ? String(payload.feedbackSummary) : null,
      payload.breakdown ? serializeJsonParam(payload.breakdown, null) : null,
      String(payload.modelVersion || 'ninetypte-v1').slice(0, 48),
    ]
  );
  return { evaluationId: res.insertId };
}
