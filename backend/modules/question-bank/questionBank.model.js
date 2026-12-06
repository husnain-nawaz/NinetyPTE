import crypto from 'node:crypto';
import { normalizePassageDocument, passagePlainText } from '../../../shared/questionPassage.js';
import { getDatabase, getDataSource, runSql } from '../../config/database.js';
import { env } from '../../config/env.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

const VALID_TRACKS = new Set(['academic', 'core']);
const QUESTION_DIFFICULTY_COLUMN = "ENUM('easy', 'medium', 'hard') NULL DEFAULT NULL";
const { qAcad, qCore } = env.databases;
const sharedQuestionTable = qAcad.host === qCore.host && qAcad.port === qCore.port && qAcad.database === qCore.database;
const SHARED_TRACK_FILTER = "(published_tracks IS NULL OR published_tracks IN (?, 'both'))";

let trackColumnReady;
let questionSchemaReady;

function ensureTrackColumn(pool) {
  trackColumnReady ??= (async () => {
    const [columns] = await pool.run("SHOW COLUMNS FROM questions WHERE Field = 'published_tracks'");
    if (columns.length) return;
    try {
      await pool.run("ALTER TABLE questions ADD COLUMN published_tracks ENUM('academic', 'core', 'both') NULL");
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  })().catch((error) => {
    trackColumnReady = undefined;
    throw error;
  });
  return trackColumnReady;
}

function resolveQuestionPool(track = 'academic') {
  return getDatabase(track === 'core' ? 'qCore' : 'qAcad');
}

function questionIdentity({ questionCode, skill, taskSlug }) {
  return JSON.stringify([questionCode.toLowerCase(), skill, taskSlug]);
}

async function ensureOptionalQuestionColumns(pool) {
  const [columns] = await pool.run("SHOW COLUMNS FROM questions WHERE Field IN ('audio_url', 'image_url', 'video_url', 'prompt_document_json')");
  const existing = new Set(columns.map(({ Field }) => Field));
  for (const [column, definition] of [
    ['audio_url', 'VARCHAR(512) NULL AFTER media_asset_id'],
    ['image_url', 'VARCHAR(512) NULL AFTER audio_url'],
    ['video_url', 'VARCHAR(512) NULL AFTER image_url'],
    ['prompt_document_json', 'LONGTEXT NULL AFTER prompt_text'],
  ]) {
    if (existing.has(column)) continue;
    try {
      await pool.run(`ALTER TABLE questions ADD COLUMN ${column} ${definition}`);
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
}

async function ensureSingleQuestionBankSchema(dbKey) {
  const pool = getDatabase(dbKey);
  await pool.run(`
    CREATE TABLE IF NOT EXISTS questions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      question_code VARCHAR(64) NOT NULL UNIQUE,
      skill ENUM('speaking', 'writing', 'reading', 'listening') NOT NULL,
      task_slug VARCHAR(80) NOT NULL,
      title VARCHAR(255) NOT NULL,
      prompt_text LONGTEXT NULL,
      prompt_document_json LONGTEXT NULL,
      transcript_text LONGTEXT NULL,
      media_asset_id INT UNSIGNED NULL,
      audio_url VARCHAR(512) NULL,
      image_url VARCHAR(512) NULL,
      video_url VARCHAR(512) NULL,
      model_answer_json LONGTEXT NULL,
      difficulty ${QUESTION_DIFFICULTY_COLUMN},
      is_prediction TINYINT(1) NOT NULL DEFAULT 0,
      prediction_month VARCHAR(32) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureOptionalQuestionColumns(pool);

  const [[difficultyColumn]] = await pool.run("SHOW COLUMNS FROM questions LIKE 'difficulty'");
  if (difficultyColumn.Null !== 'YES' || difficultyColumn.Default !== null) {
    await pool.run(`ALTER TABLE questions MODIFY COLUMN difficulty ${QUESTION_DIFFICULTY_COLUMN}`);
  }

  await pool.run(`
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
export function ensureQuestionBankTables() {
  questionSchemaReady ??= (async () => {
    await ensureSingleQuestionBankSchema('qAcad');
    if (sharedQuestionTable) await ensureTrackColumn(getDatabase('qAcad'));
    else await ensureSingleQuestionBankSchema('qCore');
  })().catch((error) => {
    questionSchemaReady = undefined;
    throw error;
  });
  return questionSchemaReady;
}

export async function listQuestionsByTrack({
  track = 'academic',
  skill,
  taskSlug,
  predictionOnly = false,
  includeInactive = false,
  includeTracks = false,
  limit = 100,
  beforeId,
}) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const pool = resolveQuestionPool(safeTrack);
  const filters = includeInactive ? [] : ['is_active = 1'];
  const params = [];

  if (sharedQuestionTable) {
    filters.push(SHARED_TRACK_FILTER);
    params.push(safeTrack);
  }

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
  const [rows] = await pool.run(
    `SELECT id, question_code AS questionCode, skill, task_slug AS taskSlug, title,
            prompt_text AS promptText, prompt_document_json AS promptDocument, transcript_text AS transcriptText,
            media_asset_id AS mediaAssetId, audio_url AS audioUrl, image_url AS imageUrl, video_url AS videoUrl,
            model_answer_json AS modelAnswer, difficulty, is_prediction AS isPrediction,
            prediction_month AS predictionMonth, is_active AS isActive, created_at AS createdAt
            ${sharedQuestionTable && includeTracks ? ', published_tracks AS publishedTracks' : ''}
     FROM questions
     ${whereClause}
     ORDER BY id DESC
     LIMIT ?`,
    params
  );

  const questions = rows.map(({ publishedTracks, ...row }) => ({
    ...row,
    track: safeTrack,
    isPrediction: Boolean(row.isPrediction),
    isActive: Boolean(row.isActive),
    modelAnswer: parseJsonColumn(row.modelAnswer, null),
    promptDocument: parseJsonColumn(row.promptDocument, null),
    ...(includeTracks && sharedQuestionTable && {
      tracks: publishedTracks && publishedTracks !== 'both' ? [safeTrack] : ['academic', 'core'],
    }),
  }));
  if (!includeTracks || sharedQuestionTable || !questions.length) return questions;

  const otherTrack = safeTrack === 'core' ? 'academic' : 'core';
  const source = await getDataSource(otherTrack === 'core' ? 'qCore' : 'qAcad');
  const matches = await source.createQueryBuilder()
    .select('q.question_code', 'questionCode')
    .addSelect('q.skill', 'skill')
    .addSelect('q.task_slug', 'taskSlug')
    .from('questions', 'q')
    .where('q.question_code IN (:...codes)', { codes: questions.map(({ questionCode }) => questionCode) })
    .getRawMany();
  const otherQuestionKeys = new Set(matches.map(questionIdentity));
  return questions.map((question) => ({
    ...question,
    tracks: otherQuestionKeys.has(questionIdentity(question)) ? ['academic', 'core'] : [safeTrack],
  }));
}

export async function findActivePracticeSpeakingQuestion({ track, taskSlug, questionId }) {
  if (!questionId || questionId.length > 64 || taskSlug.length > 80) return null;

  await ensureQuestionBankTables();
  const source = await getDataSource(track === 'core' ? 'qCore' : 'qAcad');
  const query = source.createQueryBuilder()
    .select('q.question_code', 'questionCode')
    .addSelect('q.prompt_text', 'promptText')
    .addSelect('q.transcript_text', 'transcriptText')
    .from('questions', 'q')
    .where('q.is_active = 1')
    .andWhere("q.skill = 'speaking'")
    .andWhere('q.task_slug = :taskSlug', { taskSlug });

  if (sharedQuestionTable) {
    query.andWhere("(q.published_tracks IS NULL OR q.published_tracks IN (:track, 'both'))", { track });
  }

  const byCode = await query.clone().andWhere('q.question_code = :questionId', { questionId }).getRawOne();
  if (byCode) return byCode;

  const id = Number(questionId);
  if (!/^\d+$/.test(questionId) || id < 1 || id > 4294967295) return null;
  return query.andWhere('q.id = :id', { id }).getRawOne();
}

function activeQuestionScopes(track, question) {
  if (!question?.isActive) return [];
  const published = sharedQuestionTable ? question.publishedTracks : track;
  const tracks = VALID_TRACKS.has(published) ? [published] : VALID_TRACKS;
  return Array.from(tracks, (target) => ({ track: target, skill: question.skill, taskSlug: question.taskSlug }));
}

export async function upsertQuestionInTrack(track, item, { connection, publishToBoth = false } = {}) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const run = connection ? (statement, params) => runSql(connection, statement, params) : resolveQuestionPool(safeTrack).run;
  const promptDocument = normalizePassageDocument(item.promptDocument);
  if (item.promptDocument != null && !promptDocument) {
    const error = new Error('The question passage contains unsupported formatting.');
    error.statusCode = 400;
    throw error;
  }
  const promptText = (promptDocument ? passagePlainText(promptDocument) : item.promptText) || null;
  const questionCode =
    String(item.questionCode || '').trim() ||
    `${safeTrack.toUpperCase().slice(0, 4)}-${String(item.taskSlug || 'Q').toUpperCase().slice(0, 8)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const requestedDifficulty = String(item.difficulty ?? '').trim().toLowerCase();
  const difficulty = requestedDifficulty === 'difficult' ? 'hard' : requestedDifficulty;
  const trackColumn = sharedQuestionTable ? ', published_tracks AS publishedTracks' : '';
  const [[previous]] = await run(
    `SELECT skill, task_slug AS taskSlug, difficulty, is_active AS isActive,
            prompt_text AS promptText, prompt_document_json AS promptDocument, transcript_text AS transcriptText,
            audio_url AS audioUrl, image_url AS imageUrl, video_url AS videoUrl${trackColumn}
     FROM questions WHERE question_code = ?${connection ? ' FOR UPDATE' : ''}`,
    [questionCode]
  );
  if (publishToBoth && previous && (previous.skill !== item.skill || previous.taskSlug !== item.taskSlug)) {
    const error = new Error('This question code already belongs to a different task.');
    error.statusCode = 409;
    throw error;
  }

  const storedPromptDocument = promptDocument
    ? serializeJsonParam(promptDocument, null)
    : item.promptDocument === undefined && previous?.promptText === promptText ? previous.promptDocument : null;
  const [result] = await run(
    `INSERT INTO questions (question_code, skill, task_slug, title, prompt_text, prompt_document_json, transcript_text, media_asset_id, audio_url, image_url, video_url, model_answer_json, difficulty, is_prediction, prediction_month, is_active${sharedQuestionTable ? ', published_tracks' : ''})
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${sharedQuestionTable ? ', ?' : ''})
     ON DUPLICATE KEY UPDATE
       skill = VALUES(skill),
       task_slug = VALUES(task_slug),
       title = VALUES(title),
       prompt_text = VALUES(prompt_text),
       prompt_document_json = VALUES(prompt_document_json),
       transcript_text = VALUES(transcript_text),
       media_asset_id = VALUES(media_asset_id),
       audio_url = VALUES(audio_url),
       image_url = VALUES(image_url),
       video_url = VALUES(video_url),
       model_answer_json = VALUES(model_answer_json),
       difficulty = VALUES(difficulty),
       is_prediction = VALUES(is_prediction),
       prediction_month = VALUES(prediction_month),
       is_active = VALUES(is_active)
       ${sharedQuestionTable && publishToBoth ? ", published_tracks = 'both'" : ''}`,
    [
      questionCode,
      item.skill,
      item.taskSlug,
      item.title,
      promptText,
      storedPromptDocument,
      item.transcriptText || null,
      item.mediaAssetId || null,
      item.audioUrl || null,
      item.imageUrl || null,
      item.videoUrl || null,
      item.modelAnswer ? serializeJsonParam(item.modelAnswer, null) : null,
      ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : null,
      item.isPrediction ? 1 : 0,
      item.predictionMonth || null,
      item.isActive === false ? 0 : 1,
      ...(sharedQuestionTable ? [publishToBoth ? 'both' : safeTrack] : []),
    ]
  );

  const [savedRows] = await run(
    `SELECT id, question_code AS questionCode, skill, task_slug AS taskSlug, title,
            prompt_text AS promptText, prompt_document_json AS promptDocument, transcript_text AS transcriptText,
            media_asset_id AS mediaAssetId, audio_url AS audioUrl, image_url AS imageUrl, video_url AS videoUrl,
            model_answer_json AS modelAnswer, difficulty, is_prediction AS isPrediction,
            prediction_month AS predictionMonth, is_active AS isActive, created_at AS createdAt${trackColumn}
     FROM questions WHERE question_code = ? LIMIT 1`,
    [questionCode]
  );

  const saved = savedRows?.[0];
  if (!saved) return { id: result.insertId, questionCode, track: safeTrack, changes: [] };

  const { publishedTracks, ...question } = saved;
  const changedQuestion = !previous || previous.difficulty !== question.difficulty ||
    previous.promptText !== question.promptText || previous.promptDocument !== question.promptDocument ||
    previous.transcriptText !== question.transcriptText ||
    previous.isActive !== question.isActive || previous.skill !== question.skill ||
    previous.taskSlug !== question.taskSlug || previous.publishedTracks !== publishedTracks ||
    previous.audioUrl !== question.audioUrl || previous.imageUrl !== question.imageUrl || previous.videoUrl !== question.videoUrl;
  const changes = changedQuestion
    ? [...activeQuestionScopes(safeTrack, previous), ...activeQuestionScopes(safeTrack, { ...question, publishedTracks })]
    : [];
  return {
    ...question,
    track: safeTrack,
    isPrediction: Boolean(question.isPrediction),
    isActive: Boolean(question.isActive),
    modelAnswer: parseJsonColumn(question.modelAnswer, null),
    promptDocument: parseJsonColumn(question.promptDocument, null),
    changes,
  };
}

export async function upsertQuestionInBothTracks(track, item) {
  const questionCode = String(item.questionCode || '').trim() || `BOTH-${crypto.randomUUID()}`;
  const question = { ...item, questionCode };
  const targets = sharedQuestionTable ? [track] : VALID_TRACKS;
  const connections = [];
  try {
    const savedByTrack = {};
    for (const target of targets) {
      const source = await getDataSource(target === 'core' ? 'qCore' : 'qAcad');
      const connection = source.createQueryRunner();
      connections.push(connection);
      await connection.startTransaction();
      savedByTrack[target] = await upsertQuestionInTrack(target, question, { connection, publishToBoth: true });
    }
    for (const connection of connections) await connection.commitTransaction();
    return {
      ...savedByTrack[track],
      tracks: ['academic', 'core'],
      changes: Object.values(savedByTrack).flatMap(({ changes }) => changes),
    };
  } catch (error) {
    await Promise.allSettled(connections.filter((connection) => connection.isTransactionActive).map((connection) => connection.rollbackTransaction()));
    throw error;
  } finally {
    await Promise.allSettled(connections.map((connection) => connection.release()));
  }
}

export async function deleteQuestionInTrack(track, idOrCode) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const pool = resolveQuestionPool(safeTrack);
  const numericId = Number(idOrCode);
  const hasNumericId = Number.isInteger(numericId) && numericId > 0;

  const where = hasNumericId ? '(id = ? OR question_code = ?)' : 'question_code = ?';
  const params = hasNumericId ? [numericId, String(idOrCode)] : [String(idOrCode)];
  const [visibleQuestions] = await pool.run(
    `SELECT skill, task_slug AS taskSlug FROM questions
     WHERE ${where} AND is_active = 1 ${sharedQuestionTable ? `AND ${SHARED_TRACK_FILTER}` : ''}`,
    sharedQuestionTable ? [...params, safeTrack] : params
  );
  const changes = visibleQuestions.map((question) => ({ ...question, track: safeTrack }));
  if (sharedQuestionTable) {
    const otherTrack = safeTrack === 'core' ? 'academic' : 'core';
    const [updated] = await pool.run(
      `UPDATE questions SET published_tracks = ? WHERE ${where} AND (published_tracks IS NULL OR published_tracks = 'both')`,
      [otherTrack, ...params]
    );
    if (updated.affectedRows) return { deleted: true, changes };
  }
  const [res] = await pool.run(
    `DELETE FROM questions WHERE ${where}${sharedQuestionTable ? ' AND published_tracks = ?' : ''}`,
    sharedQuestionTable ? [...params, safeTrack] : params
  );

  return { deleted: res.affectedRows > 0, changes };
}

export async function getQuestionBankSummaryCounts() {
  const banks = sharedQuestionTable ? ['academic'] : [...VALID_TRACKS];
  const entries = await Promise.all(banks.map(async (track) => {
    const [rows] = await resolveQuestionPool(track).run(
      `SELECT question_code AS questionCode, skill, task_slug AS taskSlug${sharedQuestionTable ? ', published_tracks AS publishedTracks' : ''}
       FROM questions WHERE is_active = 1`
    );
    return [track, rows];
  }));

  const counts = { academic: new Map(), core: new Map(), combined: new Map() };
  const seen = new Set();
  const increment = (group, { skill, taskSlug }) => {
    const key = `${skill}/${taskSlug}`;
    const row = counts[group].get(key);
    if (row) row.total += 1;
    else counts[group].set(key, { skill, taskSlug, total: 1 });
  };

  for (const [track, questions] of entries) {
    for (const question of questions) {
      const publishedTrack = sharedQuestionTable ? question.publishedTracks : track;
      if (publishedTrack !== 'core') increment('academic', question);
      if (publishedTrack !== 'academic') increment('core', question);

      const key = questionIdentity(question);
      if (seen.has(key)) continue;
      seen.add(key);
      increment('combined', question);
    }
  }

  return Object.fromEntries(Object.entries(counts).map(([group, rows]) => [group, [...rows.values()]]));
}

export async function listActiveQuestionMetadata(track) {
  const pool = resolveQuestionPool(track);
  if (sharedQuestionTable) await ensureTrackColumn(getDatabase('qAcad'));
  const [rows] = await pool.run(
    `SELECT id, question_code AS questionCode, skill, task_slug AS taskSlug,
            is_prediction AS isPrediction, created_at AS createdAt
     FROM questions WHERE is_active = 1 ${sharedQuestionTable ? `AND ${SHARED_TRACK_FILTER}` : ''}`,
    sharedQuestionTable ? [track] : []
  );
  return rows;
}
