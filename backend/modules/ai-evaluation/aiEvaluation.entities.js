import { EntitySchema } from 'typeorm';

export const AiEvaluations = new EntitySchema({
  name: 'ai_evaluations',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    source_type: { type: 'enum', enum: ['practice', 'mock'], default: 'practice' },
    source_ref_id: { type: 'varchar', length: 80 },
    track: { type: 'enum', enum: ['academic', 'core'], default: 'academic' },
    skill: { type: 'enum', enum: ['speaking', 'writing', 'reading', 'listening'] },
    task_slug: { type: 'varchar', length: 80 },
    overall_score: { type: 'decimal', precision: 5, scale: 2, default: 0 },
    content_score: { type: 'decimal', precision: 5, scale: 2, nullable: true },
    pronunciation_score: { type: 'decimal', precision: 5, scale: 2, nullable: true },
    fluency_score: { type: 'decimal', precision: 5, scale: 2, nullable: true },
    grammar_score: { type: 'decimal', precision: 5, scale: 2, nullable: true },
    spelling_score: { type: 'decimal', precision: 5, scale: 2, nullable: true },
    vocabulary_score: { type: 'decimal', precision: 5, scale: 2, nullable: true },
    recording_url: { type: 'varchar', length: 512, nullable: true },
    community_score_state: { type: 'enum', enum: ['listed', 'hidden', 'private'], default: 'listed' },
    feedback_summary: { type: 'text', nullable: true },
    breakdown_json: { type: 'longtext', nullable: true },
    model_version: { type: 'varchar', length: 48, default: 'ninetypte-v1' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_ai_eval_user', columns: ['user_id', 'created_at'] },
  ],
});

export const CommunityRecordings = new EntitySchema({
  name: 'community_recordings',
  columns: {
    evaluation_id: { type: 'int', unsigned: true, primary: true },
    author_name: { type: 'varchar', length: 160 },
  },
  foreignKeys: [
    { name: 'fk_community_evaluation', target: 'ai_evaluations', columnNames: ['evaluation_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
  ],
});

export const AdminAiConfig = new EntitySchema({
  name: 'admin_ai_config',
  columns: {
    id: { type: 'tinyint', unsigned: true, primary: true },
    gemini_api_key: { type: 'varchar', length: 255, nullable: true },
    gemini_model: { type: 'varchar', length: 80, nullable: true },
    free_daily_limit: { type: 'int', unsigned: true, nullable: true },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
});
