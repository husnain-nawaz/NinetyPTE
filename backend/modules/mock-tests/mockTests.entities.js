import { EntitySchema } from 'typeorm';

export const MockBlueprints = new EntitySchema({
  name: 'mock_blueprints',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    blueprint_code: { type: 'varchar', length: 80, unique: true },
    track: { type: 'enum', enum: ['academic', 'core'], default: 'academic' },
    mode: { type: 'enum', enum: ['full', 'sectional', 'timed_sectional', 'custom'], default: 'full' },
    skill_section: { type: 'enum', enum: ['all', 'speaking', 'writing', 'reading', 'listening'], default: 'all' },
    title: { type: 'varchar', length: 180 },
    duration_minutes: { type: 'int', unsigned: true, default: 120 },
    question_count: { type: 'int', unsigned: true, default: 0 },
    sections_json: { type: 'longtext', nullable: true },
    published_json: { type: 'longtext', nullable: true },
    display_order: { type: 'int', unsigned: true, default: 0 },
    is_free: { type: 'tinyint', width: 1, default: 0 },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    archived_at: { type: 'datetime', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const MockSessions = new EntitySchema({
  name: 'mock_sessions',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    blueprint_code: { type: 'varchar', length: 80 },
    track: { type: 'enum', enum: ['academic', 'core'], default: 'academic' },
    mode: { type: 'enum', enum: ['full', 'sectional', 'timed_sectional', 'custom'], default: 'full' },
    skill_section: { type: 'enum', enum: ['all', 'speaking', 'writing', 'reading', 'listening'], default: 'all' },
    title: { type: 'varchar', length: 180 },
    status: { type: 'enum', enum: ['in_progress', 'completed', 'abandoned'], default: 'in_progress' },
    elapsed_seconds: { type: 'int', unsigned: true, default: 0 },
    answers_json: { type: 'longtext', nullable: true },
    exam_json: { type: 'longtext', nullable: true },
    exam_key: { type: 'varchar', length: 36, nullable: true, unique: true },
    expires_at: { type: 'datetime', nullable: true },
    started_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    completed_at: { type: 'datetime', nullable: true },
  },
  indices: [
    { name: 'idx_mock_sessions_user', columns: ['user_id', 'completed_at'] },
  ],
});

export const MockResponses = new EntitySchema({
  name: 'mock_responses',
  columns: {
    session_id: { type: 'int', unsigned: true, primary: true },
    ordinal: { type: 'smallint', unsigned: true, primary: true },
    response_json: { type: 'longtext' },
    result_json: { type: 'longtext', nullable: true },
    grading_at: { type: 'datetime', nullable: true },
  },
  foreignKeys: [{
    name: 'fk_mock_response_session', target: 'mock_sessions',
    columnNames: ['session_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE',
  }],
});

export const MockScoreReports = new EntitySchema({
  name: 'mock_score_reports',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    session_id: { type: 'int', unsigned: true },
    user_id: { type: 'int', unsigned: true },
    overall_score: { type: 'tinyint', unsigned: true, default: 0 },
    speaking_score: { type: 'tinyint', unsigned: true, nullable: true },
    writing_score: { type: 'tinyint', unsigned: true, nullable: true },
    reading_score: { type: 'tinyint', unsigned: true, nullable: true },
    listening_score: { type: 'tinyint', unsigned: true, nullable: true },
    enabling_skills_json: { type: 'longtext', nullable: true },
    ai_feedback_json: { type: 'longtext', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  foreignKeys: [
    { name: 'fk_mock_score_session', target: 'mock_sessions', columnNames: ['session_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
  ],
});

export const MockIssueReports = new EntitySchema({
  name: 'mock_issue_reports',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    session_id: { type: 'int', unsigned: true, nullable: true },
    blueprint_code: { type: 'varchar', length: 80 },
    issue_category: { type: 'varchar', length: 80 },
    description: { type: 'text' },
    status: { type: 'enum', enum: ['open', 'resolved'], default: 'open' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});
