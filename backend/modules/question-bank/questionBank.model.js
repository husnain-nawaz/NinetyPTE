import crypto from 'node:crypto';
import { getPool } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { deleteStoredMediaByKeyOrId } from '../media/voiceStorage.service.js';

const VALID_TRACKS = new Set(['academic', 'core']);
const QUESTION_DIFFICULTY_COLUMN = "ENUM('easy', 'medium', 'hard') NULL DEFAULT NULL";

function resolveQuestionPool(track = 'academic') {
  return getPool(track === 'core' ? 'qCore' : 'qAcad');
}

async function ensureOptionalQuestionColumns(pool) {
  const [audioCols] = await pool.query("SHOW COLUMNS FROM questions LIKE 'audio_url'");
  if (!audioCols.length) {
    await pool.query('ALTER TABLE questions ADD COLUMN audio_url VARCHAR(512) NULL AFTER media_asset_id');
  }
  const [imageCols] = await pool.query("SHOW COLUMNS FROM questions LIKE 'image_url'");
  if (!imageCols.length) {
    await pool.query('ALTER TABLE questions ADD COLUMN image_url VARCHAR(512) NULL AFTER audio_url');
  }
}

async function ensureSingleQuestionBankSchema(dbKey) {
  const pool = getPool(dbKey);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS questions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      question_code VARCHAR(64) NOT NULL UNIQUE,
      skill ENUM('speaking', 'writing', 'reading', 'listening') NOT NULL,
      task_slug VARCHAR(80) NOT NULL,
      title VARCHAR(255) NOT NULL,
      prompt_text LONGTEXT NULL,
      transcript_text LONGTEXT NULL,
      media_asset_id INT UNSIGNED NULL,
      audio_url VARCHAR(512) NULL,
      image_url VARCHAR(512) NULL,
      model_answer_json LONGTEXT NULL,
      difficulty ${QUESTION_DIFFICULTY_COLUMN},
      is_prediction TINYINT(1) NOT NULL DEFAULT 0,
      prediction_month VARCHAR(32) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureOptionalQuestionColumns(pool);

  const [[difficultyColumn]] = await pool.query("SHOW COLUMNS FROM questions LIKE 'difficulty'");
  if (difficultyColumn.Null !== 'YES' || difficultyColumn.Default !== null) {
    await pool.query(`ALTER TABLE questions MODIFY COLUMN difficulty ${QUESTION_DIFFICULTY_COLUMN}`);
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS question_bank_tags (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      question_id INT UNSIGNED NOT NULL,
      tag_name VARCHAR(64) NOT NULL,
      UNIQUE KEY uq_question_tag (question_id, tag_name),
      CONSTRAINT fk_qb_tag_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

/**
 * Ensures both PTE Academic (`u340392193_npte_q_acad`) and PTE Core (`u340392193_npte_q_core`) question banks exist.
 */
export async function ensureQuestionBankTables() {
  await ensureSingleQuestionBankSchema('qAcad');
  await ensureSingleQuestionBankSchema('qCore');
}

export async function listQuestionsByTrack({
  track = 'academic',
  skill,
  taskSlug,
  predictionOnly = false,
  includeInactive = false,
  limit = 100,
  beforeId,
}) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const pool = resolveQuestionPool(safeTrack);
  const filters = includeInactive ? [] : ['is_active = 1'];
  const params = [];

  if (skill) {
    filters.push('skill = ?');
    params.push(skill);
  }
  if (taskSlug) {
    filters.push('task_slug = ?');
    params.push(taskSlug);
  }
  if (predictionOnly) {
    filters.push('is_prediction = 1');
  }
  const cursor = Number(beforeId);
  if (Number.isSafeInteger(cursor) && cursor > 0) {
    filters.push('id < ?');
    params.push(cursor);
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  params.push(Math.min(Math.max(Number(limit) || 100, 1), 300));
  const [rows] = await pool.query(
    `SELECT id, question_code AS questionCode, skill, task_slug AS taskSlug, title,
            prompt_text AS promptText, transcript_text AS transcriptText,
            media_asset_id AS mediaAssetId, audio_url AS audioUrl, image_url AS imageUrl,
            model_answer_json AS modelAnswer, difficulty, is_prediction AS isPrediction,
            prediction_month AS predictionMonth, is_active AS isActive, created_at AS createdAt
     FROM questions
     ${whereClause}
     ORDER BY id DESC
     LIMIT ?`,
    params
  );

  return rows.map((row) => ({
    ...row,
    track: safeTrack,
    isPrediction: Boolean(row.isPrediction),
    isActive: Boolean(row.isActive),
    modelAnswer: parseJsonColumn(row.modelAnswer, null),
  }));
}

export async function upsertQuestionInTrack(track, item) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const pool = resolveQuestionPool(safeTrack);
  const questionCode =
    String(item.questionCode || '').trim() ||
    `${safeTrack.toUpperCase().slice(0, 4)}-${String(item.taskSlug || 'Q').toUpperCase().slice(0, 8)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const difficulty = String(item.difficulty ?? '').toLowerCase();

  const [result] = await pool.query(
    `INSERT INTO questions (question_code, skill, task_slug, title, prompt_text, transcript_text, media_asset_id, audio_url, image_url, model_answer_json, difficulty, is_prediction, prediction_month, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       skill = VALUES(skill),
       task_slug = VALUES(task_slug),
       title = VALUES(title),
       prompt_text = VALUES(prompt_text),
       transcript_text = VALUES(transcript_text),
       media_asset_id = VALUES(media_asset_id),
       audio_url = VALUES(audio_url),
       image_url = VALUES(image_url),
       model_answer_json = VALUES(model_answer_json),
       difficulty = VALUES(difficulty),
       is_prediction = VALUES(is_prediction),
       prediction_month = VALUES(prediction_month),
       is_active = VALUES(is_active)`,
    [
      questionCode,
      item.skill,
      item.taskSlug,
      item.title,
      item.promptText || null,
      item.transcriptText || null,
      item.mediaAssetId || null,
      item.audioUrl || null,
      item.imageUrl || null,
      item.modelAnswer ? serializeJsonParam(item.modelAnswer, null) : null,
      ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : null,
      item.isPrediction ? 1 : 0,
      item.predictionMonth || null,
      item.isActive === false ? 0 : 1,
    ]
  );

  const [savedRows] = await pool.query(
    `SELECT id, question_code AS questionCode, skill, task_slug AS taskSlug, title,
            prompt_text AS promptText, transcript_text AS transcriptText,
            media_asset_id AS mediaAssetId, audio_url AS audioUrl, image_url AS imageUrl,
            model_answer_json AS modelAnswer, difficulty, is_prediction AS isPrediction,
            prediction_month AS predictionMonth, is_active AS isActive, created_at AS createdAt
     FROM questions WHERE question_code = ? LIMIT 1`,
    [questionCode]
  );

  const saved = savedRows?.[0];
  return saved
    ? {
        ...saved,
        track: safeTrack,
        isPrediction: Boolean(saved.isPrediction),
        isActive: Boolean(saved.isActive),
        modelAnswer: parseJsonColumn(saved.modelAnswer, null),
      }
    : { id: result.insertId, questionCode, track: safeTrack };
}

function extractMediaAssetKey(url = '') {
  const match = /\/api\/media\/file\/([a-z0-9_-]+)/i.exec(String(url || ''));
  return match ? match[1] : '';
}

async function isMediaStillReferenced(mediaAssetId, assetKey) {
  for (const dbKey of ['qAcad', 'qCore']) {
    const pool = getPool(dbKey);
    const clauses = [];
    const params = [];
    if (mediaAssetId) {
      clauses.push('media_asset_id = ?');
      params.push(mediaAssetId);
    }
    if (assetKey) {
      clauses.push('audio_url LIKE ? OR image_url LIKE ?');
      params.push(`%/${assetKey}%`, `%/${assetKey}%`);
    }
    if (!clauses.length) continue;
    const [rows] = await pool.query(
      `SELECT id FROM questions WHERE ${clauses.join(' OR ')} LIMIT 1`,
      params
    );
    if (rows?.length) return true;
  }
  return false;
}

export async function deleteQuestionInTrack(track, idOrCode) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const pool = resolveQuestionPool(safeTrack);
  const numericId = Number(idOrCode);
  const hasNumericId = Number.isInteger(numericId) && numericId > 0;

  const [existingRows] = hasNumericId
    ? await pool.query(
        'SELECT id, media_asset_id AS mediaAssetId, audio_url AS audioUrl, image_url AS imageUrl FROM questions WHERE id = ? OR question_code = ?',
        [numericId, String(idOrCode)]
      )
    : await pool.query(
        'SELECT id, media_asset_id AS mediaAssetId, audio_url AS audioUrl, image_url AS imageUrl FROM questions WHERE question_code = ?',
        [String(idOrCode)]
      );

  const [res] = hasNumericId
    ? await pool.query('DELETE FROM questions WHERE id = ? OR question_code = ?', [numericId, String(idOrCode)])
    : await pool.query('DELETE FROM questions WHERE question_code = ?', [String(idOrCode)]);

  if (res.affectedRows > 0 && Array.isArray(existingRows)) {
    for (const row of existingRows) {
      const candidateKeys = [
        extractMediaAssetKey(row.audioUrl),
        extractMediaAssetKey(row.imageUrl),
      ].filter(Boolean);
      const uniqueKeys = [...new Set(candidateKeys)];
      if (row.mediaAssetId) {
        const referenced = await isMediaStillReferenced(row.mediaAssetId, uniqueKeys[0] || '').catch(() => true);
        if (!referenced) {
          await deleteStoredMediaByKeyOrId({ id: row.mediaAssetId }).catch(() => {});
        }
      }
      for (const assetKey of uniqueKeys) {
        const referenced = await isMediaStillReferenced(null, assetKey).catch(() => true);
        if (!referenced) {
          await deleteStoredMediaByKeyOrId({ assetKey }).catch(() => {});
        }
      }
    }
  }

  return res.affectedRows > 0;
}

export async function getQuestionBankSummaryCounts() {
  const [acadRows] = await getPool('qAcad').query(
    `SELECT skill, task_slug AS taskSlug, COUNT(*) AS total
     FROM questions WHERE is_active = 1 GROUP BY skill, task_slug`
  );
  const [coreRows] = await getPool('qCore').query(
    `SELECT skill, task_slug AS taskSlug, COUNT(*) AS total
     FROM questions WHERE is_active = 1 GROUP BY skill, task_slug`
  );
  return { academic: acadRows, core: coreRows };
}
