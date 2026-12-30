import { LEARNING_RETENTION_MONTHS } from '../../shared/learningRetention.js';

export const storedLearningDay = age => age === 'stat_date' || age === 'exam_date';
export const retiredLearningDate = age => `DATE_SUB(${storedLearningDay(age) ? 'UTC_DATE()' : 'CURRENT_TIMESTAMP()'}, INTERVAL ${LEARNING_RETENTION_MONTHS} MONTH)`;
export const learningRecordingScope = "purpose = 'user_recording' AND owner_user_id IS NOT NULL AND (storage_provider = 'external' OR file_url LIKE '/api/media/voice/%')";

export const learningTables = {
  ai_evaluations: { database: 'aiEval', indexes: {
    idx_eval_community: ['track', 'skill', 'task_slug', 'source_ref_id', 'source_type', 'learning_reset_id', 'created_at', 'id'],
    idx_eval_site_activity: ['source_type', 'learning_reset_id', 'created_at', 'skill', 'task_slug'],
  } },
  mock_sessions: { database: 'mocks', age: 'started_at' },
  mock_issue_reports: { database: 'mocks' },
  practice_attempts: { database: 'practice', indexes: { idx_practice_site_activity: ['learning_reset_id', 'created_at', 'skill', 'task_slug'] } },
  voice_pitch_results: { database: 'practice' },
  community_answers: { database: 'practice', indexes: { idx_forum_recent: ['question_code', 'learning_reset_id', 'created_at', 'id'] } },
  community_replies: { database: 'practice', indexes: { idx_community_reply_thread: ['topic_type', 'topic_id', 'learning_reset_id', 'id'] } },
  question_issue_reports: { database: 'practice' },
  question_appearances: { database: 'practice', age: 'exam_date', composite: ['track', 'question_id', 'exam_date', 'user_id'] },
  practice_notes: { database: 'practice', age: 'updated_at', replaceUnique: ['uq_user_question_note', ['user_id', 'question_code']] },
  practice_vocab_words: { database: 'practice', age: 'updated_at', replaceUnique: ['uq_vocab_user_word', ['user_id', 'word']] },
  daily_progress_stats: { database: 'stats', age: 'stat_date', replaceUnique: ['uq_user_date_track', ['user_id', 'stat_date', 'track']] },
  daily_study_plans: { database: 'stats', replaceUnique: ['uq_user_study_date_track', ['user_id', 'track', 'stat_date']] },
  skill_analytics_snapshots: { database: 'stats', age: 'updated_at', replaceUnique: ['uq_user_track_period', ['user_id', 'track', 'period_key']] },
  media_assets: { database: 'media', owner: 'owner_user_id', recording: true },
};

export function recoverableLearningData(table, alias = '') {
  const age = learningTables[table].age ?? 'created_at';
  const column = alias ? `${alias}.${age}` : age;
  return `(${column} > ${retiredLearningDate(age)} OR ? > UTC_TIMESTAMP())`;
}

export function visibleLearningData(_table, alias = '') {
  const prefix = alias ? `${alias}.` : '';
  // The cleanup worker combines record age with the user's current billing term before deletion.
  return `${prefix}learning_reset_id = 0`;
}
