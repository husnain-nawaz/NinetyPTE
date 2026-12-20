import { EntitySchema } from 'typeorm';

export const Questions = new EntitySchema({
  name: 'questions',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    question_code: { type: 'varchar', length: 64, unique: true },
    skill: { type: 'enum', enum: ['speaking', 'writing', 'reading', 'listening'] },
    task_slug: { type: 'varchar', length: 80 },
    title: { type: 'varchar', length: 255 },
    prompt_text: { type: 'longtext', nullable: true },
    prompt_document_json: { type: 'longtext', nullable: true },
    transcript_text: { type: 'longtext', nullable: true },
    media_asset_id: { type: 'int', unsigned: true, nullable: true },
    audio_url: { type: 'varchar', length: 512, nullable: true },
    image_url: { type: 'varchar', length: 512, nullable: true },
    image_type: { type: 'varchar', length: 32, nullable: true },
    video_url: { type: 'varchar', length: 512, nullable: true },
    model_answer_json: { type: 'longtext', nullable: true },
    difficulty: { type: 'enum', enum: ['easy', 'medium', 'hard'], nullable: true },
    is_prediction: { type: 'tinyint', width: 1, default: 0 },
    prediction_month: { type: 'varchar', length: 32, nullable: true },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    published_tracks: { type: 'enum', enum: ['academic', 'core', 'both'], nullable: true },
    core_inherited: { type: 'tinyint', width: 1, default: 0 },
    core_link_draft: { type: 'tinyint', width: 1, default: 0 },
  },
});

export const QuestionBankTags = new EntitySchema({
  name: 'question_bank_tags',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    question_id: { type: 'int', unsigned: true },
    tag_name: { type: 'varchar', length: 64 },
  },
  indices: [
    { name: 'uq_question_tag', columns: ['question_id', 'tag_name'], unique: true },
  ],
  foreignKeys: [
    { name: 'fk_qb_tag_question', target: 'questions', columnNames: ['question_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
  ],
});

export const QuestionRecycleBin = new EntitySchema({
  name: 'question_recycle_bin',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    question_id: { type: 'int', unsigned: true },
    track: { type: 'enum', enum: ['academic', 'core'] },
    kind: { type: 'enum', enum: ['deleted', 'unlinked'] },
    removed_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'uq_question_recycle_track', columns: ['question_id', 'track'], unique: true },
    { name: 'ix_question_recycle_kind', columns: ['track', 'kind', 'removed_at'] },
  ],
  foreignKeys: [
    { name: 'fk_question_recycle_question', target: 'questions', columnNames: ['question_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
  ],
});
