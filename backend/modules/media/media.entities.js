import { EntitySchema } from 'typeorm';

export const MediaAssets = new EntitySchema({
  name: 'media_assets',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    asset_key: { type: 'varchar', length: 96, unique: true },
    owner_user_id: { type: 'int', unsigned: true, nullable: true },
    recording_origin_owner_id: { type: 'int', unsigned: true, nullable: true },
    purpose: { type: 'enum', enum: ['question_audio', 'user_recording', 'video', 'image', 'resource'], default: 'user_recording' },
    storage_provider: { type: 'enum', enum: ['local', 'r2', 's3', 'external'], default: 'local' },
    file_url: { type: 'varchar', length: 512 },
    storage_path: { type: 'varchar', length: 512, nullable: true },
    recording_move_path: { type: 'varchar', length: 512, nullable: true },
    mime_type: { type: 'varchar', length: 96, nullable: true },
    original_name: { type: 'varchar', length: 255, nullable: true },
    byte_size: { type: 'bigint', unsigned: true, default: 0 },
    duration_ms: { type: 'int', unsigned: true, nullable: true },
    transcript_text: { type: 'longtext', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    trashed_at: { type: 'datetime', nullable: true },
    purge_started_at: { type: 'datetime', nullable: true },
  },
  indices: [
    { name: 'idx_media_owner', columns: ['owner_user_id', 'created_at'] },
  ],
});
