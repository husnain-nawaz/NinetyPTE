import { EntitySchema } from 'typeorm';

export const DailyProgressStats = new EntitySchema({
  name: 'daily_progress_stats',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    stat_date: { type: 'date' },
    track: { type: 'enum', enum: ['academic', 'core'], default: 'academic' },
    speaking_count: { type: 'int', unsigned: true, default: 0 },
    speaking_seconds: { type: 'int', unsigned: true, default: 0 },
    speaking_avg: { type: 'decimal', precision: 5, scale: 2, default: 0 },
    writing_count: { type: 'int', unsigned: true, default: 0 },
    writing_seconds: { type: 'int', unsigned: true, default: 0 },
    writing_avg: { type: 'decimal', precision: 5, scale: 2, default: 0 },
    reading_count: { type: 'int', unsigned: true, default: 0 },
    reading_seconds: { type: 'int', unsigned: true, default: 0 },
    reading_avg: { type: 'decimal', precision: 5, scale: 2, default: 0 },
    listening_count: { type: 'int', unsigned: true, default: 0 },
    listening_seconds: { type: 'int', unsigned: true, default: 0 },
    listening_avg: { type: 'decimal', precision: 5, scale: 2, default: 0 },
    total_avg_score: { type: 'decimal', precision: 5, scale: 2, default: 0 },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'uq_user_date_track', columns: ['user_id', 'stat_date', 'track'], unique: true },
  ],
});

export const SkillAnalyticsSnapshots = new EntitySchema({
  name: 'skill_analytics_snapshots',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    track: { type: 'enum', enum: ['academic', 'core'], default: 'academic' },
    period_key: { type: 'varchar', length: 32 },
    metrics_json: { type: 'longtext', nullable: true },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'uq_user_track_period', columns: ['user_id', 'track', 'period_key'], unique: true },
  ],
});
