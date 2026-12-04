import { getPool } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

const getAiPool = () => getPool('aiEval');
const getAdminPool = () => getPool('admin');

/**
 * Ensures AI scoring & feedback table (`u340392193_npte_ai_eval`) and private admin AI key store (`u340392193_npte_admin`) exist.
 */
export async function ensureAiEvaluationTables() {
  const pool = getAiPool();
  await pool.query(`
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

  const [recCols] = await pool.query("SHOW COLUMNS FROM ai_evaluations LIKE 'recording_url'");
  if (!recCols.length) {
    await pool.query('ALTER TABLE ai_evaluations ADD COLUMN recording_url VARCHAR(512) NULL AFTER vocabulary_score');
  }

  const adminPool = getAdminPool();
  await adminPool.query(`
    CREATE TABLE IF NOT EXISTS admin_ai_config (
      id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
      gemini_api_key VARCHAR(255) NULL,
      gemini_model VARCHAR(80) NULL,
      free_daily_limit INT UNSIGNED NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function getPrivateAiConfig() {
  try {
    const adminPool = getAdminPool();
    const [rows] = await adminPool.query(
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

  await adminPool.query(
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

export async function listUserAiEvaluations(userId) {
  const pool = getAiPool();
  const [rows] = await pool.query(
    `SELECT id, source_type AS sourceType, source_ref_id AS sourceRefId, track, skill,
            task_slug AS taskSlug, overall_score AS overallScore, content_score AS contentScore,
            pronunciation_score AS pronunciationScore, fluency_score AS fluencyScore,
            grammar_score AS grammarScore, spelling_score AS spellingScore,
            vocabulary_score AS vocabularyScore, recording_url AS recordingUrl,
            feedback_summary AS feedbackSummary,
            breakdown_json AS breakdown, model_version AS modelVersion, created_at AS createdAt
     FROM ai_evaluations WHERE user_id = ? ORDER BY id DESC LIMIT 100`,
    [userId]
  );
  return rows.map((row) => ({ ...row, breakdown: parseJsonColumn(row.breakdown, null) }));
}

export async function countTodayUserAiEvaluations(userId) {
  const pool = getAiPool();
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS cnt
     FROM ai_evaluations
     WHERE user_id = ?
       AND model_version NOT LIKE 'deterministic%'
       AND created_at >= UTC_DATE()`,
    [userId]
  );
  return Number(rows?.[0]?.cnt || 0);
}

export async function saveAiEvaluation(userId, payload) {
  const pool = getAiPool();
  const [res] = await pool.query(
    `INSERT INTO ai_evaluations (user_id, source_type, source_ref_id, track, skill, task_slug, overall_score, content_score, pronunciation_score, fluency_score, grammar_score, spelling_score, vocabulary_score, recording_url, feedback_summary, breakdown_json, model_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      payload.sourceType || 'practice',
      String(payload.sourceRefId || 'adhoc'),
      payload.track || 'academic',
      payload.skill,
      payload.taskSlug || 'general',
      Number(payload.overallScore) || 0,
      payload.contentScore ?? null,
      payload.pronunciationScore ?? null,
      payload.fluencyScore ?? null,
      payload.grammarScore ?? null,
      payload.spellingScore ?? null,
      payload.vocabularyScore ?? null,
      payload.recordingUrl || null,
      payload.feedbackSummary || null,
      payload.breakdown ? serializeJsonParam(payload.breakdown, null) : null,
      payload.modelVersion || 'ninetypte-v1',
    ]
  );
  return { evaluationId: res.insertId };
}
