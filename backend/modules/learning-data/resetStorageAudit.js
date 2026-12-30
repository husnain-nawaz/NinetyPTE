import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { learningRecordingScope, learningTables } from './learningDataPolicy.js';

const payloads = {
  ai_evaluations: ['feedback_summary', 'breakdown_json'],
  mock_sessions: ['answers_json', 'exam_json'],
  mock_issue_reports: ['description'],
  practice_attempts: ['response_text'],
  voice_pitch_results: ['samples_json'],
  community_answers: ['answer_text'],
  community_replies: ['answer_text'],
  question_issue_reports: ['reason'],
  practice_notes: ['note_text'],
  practice_vocab_words: ['word', 'note', 'ipa'],
  skill_analytics_snapshots: ['metrics_json'],
};

const mockPayloads = {
  mock_responses: ['response_json', 'result_json'],
  mock_score_reports: ['enabling_skills_json', 'ai_feedback_json'],
};

const numeric = value => Number(value) || 0;
const contentBytes = (fields, alias = '') => fields.map(field => `COALESCE(OCTET_LENGTH(${alias}${field}), 0)`).join(' + ') || '0';
let resumeSchema;

async function readResumeStorage(ownerId) {
  resumeSchema ??= ensureTables('cms', ['job_resumes']).catch(error => { resumeSchema = null; throw error; });
  await resumeSchema;
  const source = await getDataSource('cms');
  const [rows] = await source.query('SELECT COUNT(*) AS records, SUM(byte_size) AS bytes FROM job_resumes WHERE user_id = ?', [ownerId]);
  return rows;
}

async function measureStorage(connection, job, ensureLearningTable, wholeProfile) {
  const snapshot = { measuredAt: new Date().toISOString(), recordingBytes: 0, recordings: 0, unmeasuredRecordings: 0,
    learningBytes: 0, learningRecords: 0, evaluations: 0, mockTests: 0, practiceAttempts: 0,
    profileFileBytes: 0, profileFiles: 0, unavailableSections: [] };
  for (const [table, { database, owner = 'user_id', recording }] of Object.entries(learningTables)) {
    try {
      await ensureLearningTable(table, database);
      const source = await getDataSource(database);
      const scope = `r.${owner} = ?${wholeProfile ? '' : ' AND r.learning_reset_id = ?'}`;
      const args = wholeProfile ? [job.user_id] : [job.user_id, job.id];
      if (recording) {
        const [media] = await source.query(`SELECT COUNT(*) AS records,
          SUM(IF(storage_provider <> 'external', byte_size, 0)) AS bytes,
          SUM(storage_provider = 'external' OR byte_size = 0) AS unmeasured,
          SUM(COALESCE(OCTET_LENGTH(transcript_text), 0)) AS transcriptBytes
          FROM media_assets r WHERE ${scope} AND ${learningRecordingScope}`, args);
        snapshot.recordings = numeric(media.records);
        snapshot.recordingBytes = numeric(media.bytes);
        snapshot.unmeasuredRecordings = numeric(media.unmeasured);
        snapshot.learningBytes += numeric(media.transcriptBytes);
        continue;
      }

      const [rows] = await source.query(`SELECT COUNT(*) AS records, SUM(${contentBytes(payloads[table] ?? [], 'r.')}) AS bytes
        FROM ${table} r WHERE ${scope}`, args);
      snapshot.learningRecords += numeric(rows.records);
      snapshot.learningBytes += numeric(rows.bytes);
      if (table === 'ai_evaluations') snapshot.evaluations = numeric(rows.records);
      if (table === 'practice_attempts') snapshot.practiceAttempts = numeric(rows.records);
      if (table === 'mock_sessions') {
        snapshot.mockTests = numeric(rows.records);
        for (const [child, fields] of Object.entries(mockPayloads)) {
          const [related] = await source.query(`SELECT COUNT(*) AS records, SUM(${contentBytes(fields, 'detail.')}) AS bytes
            FROM mock_sessions r JOIN ${child} detail ON detail.session_id = r.id WHERE ${scope}`, args);
          snapshot.learningRecords += numeric(related.records);
          snapshot.learningBytes += numeric(related.bytes);
        }
      }
    } catch (error) {
      snapshot.unavailableSections.push(table);
      console.error('[Reset storage measurement]', job.id, table, error.code || error.message);
    }
  }
  if (job.kind === 'profile') {
    try {
      const [profile] = await connection.query('SELECT OCTET_LENGTH(profile_photo) AS bytes FROM users WHERE id = ?', [job.user_id]);
      const photo = numeric(profile?.bytes);
      snapshot.profileFileBytes = photo;
      snapshot.profileFiles = Number(photo > 0);
      const resumes = await readResumeStorage(job.user_id);
      snapshot.profileFileBytes += numeric(resumes.bytes);
      snapshot.profileFiles += numeric(resumes.records);
    } catch (error) {
      snapshot.unavailableSections.push('profile_files');
      console.error('[Reset storage measurement]', job.id, 'profile files', error.code || error.message);
    }
  }
  return snapshot;
}

export async function captureResetStorage(connection, job, ensureLearningTable, phase = 'archive') {
  const purge = phase === 'purge';
  const field = purge ? 'purge_storage' : 'archive_storage';
  if (job[field]) return;
  try {
    const snapshot = await measureStorage(connection, job, ensureLearningTable, purge && job.kind === 'profile');
    await connection.query(`UPDATE learning_data_resets SET ${field} = ?${purge ? '' : ', archive_measured_at = UTC_TIMESTAMP(3)'}
      WHERE id = ? AND ${field} IS NULL`, [JSON.stringify(snapshot), job.id]);
  } catch (error) {
    // Storage audit failures must not prevent a restore or a planned data purge.
    console.error('[Reset storage audit]', job.id, phase, error.code || error.message);
  }
}
