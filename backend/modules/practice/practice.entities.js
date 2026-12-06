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

export const CommunityAnswers = new EntitySchema({
  name: 'community_answers',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    user_name: { type: 'varchar', length: 120 },
    question_code: { type: 'varchar', length: 64 },
    answer_text: { type: 'text' },
    likes_count: { type: 'int', unsigned: true, default: 0 },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_community_qcode', columns: ['question_code', 'created_at'] },
  ],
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
