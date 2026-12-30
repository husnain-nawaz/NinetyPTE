import { EntitySchema } from 'typeorm';

export const PracticeAttempts = new EntitySchema({
  name: 'practice_attempts',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    track: { type: 'enum', enum: ['academic', 'core'], default: 'academic' },
    skill: { type: 'enum', enum: ['speaking', 'writing', 'reading', 'listening'] },
    task_slug: { type: 'varchar', length: 80 },
    question_code: { type: 'varchar', length: 64 },
    response_text: { type: 'longtext', nullable: true },
    audio_media_id: { type: 'int', unsigned: true, nullable: true },
    duration_seconds: { type: 'int', unsigned: true, default: 0 },
    score_obtained: { type: 'decimal', precision: 5, scale: 2, default: 0 },
    score_max: { type: 'decimal', precision: 5, scale: 2, default: 90 },
    is_ai_scored: { type: 'tinyint', width: 1, default: 1 },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_practice_user_date', columns: ['user_id', 'created_at'] },
  ],
});

export const VoicePitchResults = new EntitySchema({
  name: 'voice_pitch_results',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    session_id: { type: 'char', length: 36 },
    duration_ms: { type: 'int', unsigned: true },
    score: { type: 'tinyint', unsigned: true },
    average_hz: { type: 'smallint', unsigned: true },
    min_hz: { type: 'smallint', unsigned: true },
    max_hz: { type: 'smallint', unsigned: true },
    average_dbfs: { type: 'smallint' },
    voiced_samples: { type: 'smallint', unsigned: true },
    clipped_samples: { type: 'smallint', unsigned: true },
    samples_json: { type: 'longtext' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'uq_voice_pitch_user_session', columns: ['user_id', 'session_id'], unique: true },
    { name: 'idx_voice_pitch_user_latest', columns: ['user_id', 'id'] },
  ],
});

export const PracticeNotes = new EntitySchema({
  name: 'practice_notes',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    question_code: { type: 'varchar', length: 64 },
    note_text: { type: 'text' },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'uq_user_question_note', columns: ['user_id', 'question_code'], unique: true },
  ],
});

export const PracticeVocabWords = new EntitySchema({
  name: 'practice_vocab_words',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    word: { type: 'varchar', length: 80, collation: 'utf8mb4_bin' },
    is_known: { type: 'tinyint', width: 1, default: 0 },
    saved_at: { type: 'datetime', nullable: true },
    note: { type: 'varchar', length: 500, nullable: true },
    ipa: { type: 'varchar', length: 160, nullable: true },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'uq_vocab_user_word', columns: ['user_id', 'word'], unique: true },
  ],
});

export const CommunityAnswers = new EntitySchema({
  name: 'community_answers',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    user_name: { type: 'varchar', length: 120 },
    question_code: { type: 'varchar', length: 64 },
    answer_text: { type: 'text' },
    category: { type: 'varchar', length: 16, default: 'Forum' },
    likes_count: { type: 'int', unsigned: true, default: 0 },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_community_qcode', columns: ['question_code', 'created_at'] },
  ],
});

export const CommunityReplies = new EntitySchema({
  name: 'community_replies',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    topic_type: { type: 'enum', enum: ['forum', 'score'] },
    topic_id: { type: 'int', unsigned: true },
    reply_to_id: { type: 'int', unsigned: true, nullable: true },
    user_id: { type: 'int', unsigned: true },
    user_name: { type: 'varchar', length: 120 },
    answer_text: { type: 'text' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const QuestionIssueReports = new EntitySchema({
  name: 'question_issue_reports',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    question_code: { type: 'varchar', length: 64 },
    reason: { type: 'varchar', length: 160 },
    status: { type: 'enum', enum: ['open', 'resolved'], default: 'open' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const QuestionAppearances = new EntitySchema({
  name: 'question_appearances',
  columns: {
    track: { type: 'enum', enum: ['academic', 'core'], primary: true },
    question_id: { type: 'bigint', unsigned: true, primary: true },
    exam_date: { type: 'date', primary: true },
    user_id: { type: 'int', unsigned: true, primary: true },
    skill: { type: 'varchar', length: 16 },
    task_slug: { type: 'varchar', length: 80 },
  },
  indices: [
    { name: 'idx_appearances_scope', columns: ['track', 'skill', 'task_slug', 'question_id'] },
    { name: 'idx_appearances_recent', columns: ['track', 'exam_date', 'question_id', 'user_id'] },
  ],
});
