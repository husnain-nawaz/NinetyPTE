import { EntitySchema } from 'typeorm';

export const LearningDataResets = new EntitySchema({
  name: 'learning_data_resets',
  columns: {
    id: { type: 'bigint', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    active_user_id: { type: 'int', unsigned: true, nullable: true },
    status: { type: 'enum', enum: ['hiding', 'pending', 'restoring', 'purging', 'restored', 'purged'] },
    requested_at: { type: 'datetime', precision: 3 },
    purge_at: { type: 'datetime', precision: 3 },
    restored_by: { type: 'int', unsigned: true, nullable: true },
    restored_at: { type: 'datetime', precision: 3, nullable: true },
    recovery_reference: { type: 'varchar', length: 120, nullable: true },
  },
  indices: [
    { name: 'uq_active_learning_reset', columns: ['active_user_id'], unique: true },
    { name: 'idx_learning_reset_user', columns: ['user_id', 'status', 'requested_at'] },
    { name: 'idx_due_learning_reset', columns: ['status', 'purge_at', 'id'] },
  ],
});
