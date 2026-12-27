import { EntitySchema } from 'typeorm';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../shared/learningRetention.js';

export const LearningDataResets = new EntitySchema({
  name: 'learning_data_resets',
  columns: {
    id: { type: 'bigint', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    active_user_id: { type: 'int', unsigned: true, nullable: true },
    kind: { type: 'enum', enum: ['learning', 'profile'], default: 'learning' },
    active_profile_user_id: { type: 'int', unsigned: true, nullable: true },
    replacement_user_id: { type: 'int', unsigned: true, nullable: true },
    recovery_email: { type: 'varchar', length: 190, nullable: true },
    requested_by_name: { type: 'varchar', length: 120, nullable: true },
    archive_storage: { type: 'json', nullable: true },
    purge_storage: { type: 'json', nullable: true },
    archive_measured_at: { type: 'datetime', precision: 3, nullable: true },
    status: { type: 'enum', enum: ['hiding', 'pending', 'restoring', 'purging', 'restored', 'purged'] },
    requested_at: { type: 'datetime', precision: 3 },
    purge_at: { type: 'datetime', precision: 3 },
    restored_by: { type: 'int', unsigned: true, nullable: true },
    restored_at: { type: 'datetime', precision: 3, nullable: true },
    purged_at: { type: 'datetime', precision: 3, nullable: true },
    recovery_reference: { type: 'varchar', length: 120, nullable: true },
  },
  indices: [
    { name: 'uq_active_learning_reset', columns: ['active_user_id'], unique: true },
    { name: 'uq_active_profile_deletion', columns: ['active_profile_user_id'], unique: true },
    { name: 'idx_profile_replacement', columns: ['replacement_user_id', 'status'] },
    { name: 'idx_recovery_email', columns: ['recovery_email'] },
    { name: 'idx_learning_reset_user', columns: ['user_id', 'status', 'requested_at'] },
    { name: 'idx_due_learning_reset', columns: ['status', 'purge_at', 'id'] },
    { name: 'idx_learning_reset_requested', columns: ['requested_at', 'id'] },
    { name: 'idx_reset_storage_audit', columns: ['status', 'archive_measured_at', 'id'] },
  ],
});

export const LearningRecoveryReferrals = new EntitySchema({
  name: 'learning_recovery_referrals',
  columns: {
    reset_id: { type: 'bigint', unsigned: true, primary: true },
    case_id: { type: 'int', unsigned: true },
    reason: { type: 'varchar', length: LEARNING_RECOVERY_REASON_LIMIT },
    referred_by: { type: 'int', unsigned: true },
    referred_at: { type: 'datetime', precision: 3, default: () => 'CURRENT_TIMESTAMP(3)' },
    declined_by: { type: 'int', unsigned: true, nullable: true },
    declined_at: { type: 'datetime', precision: 3, nullable: true },
    decline_reason: { type: 'varchar', length: LEARNING_RECOVERY_REASON_LIMIT, nullable: true },
  },
  indices: [{ name: 'idx_recovery_case', columns: ['case_id', 'referred_at'] }],
  foreignKeys: [{ target: 'learning_data_resets', columnNames: ['reset_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' }],
});

export const LearningRecoveryDecisions = new EntitySchema({
  name: 'learning_recovery_decisions',
  columns: {
    id: { type: 'bigint', unsigned: true, primary: true, generated: 'increment' },
    reset_id: { type: 'bigint', unsigned: true },
    actor_id: { type: 'int', unsigned: true },
    action: { type: 'enum', enum: ['approved', 'declined', 'reopened'] },
    reason: { type: 'varchar', length: LEARNING_RECOVERY_REASON_LIMIT },
    created_at: { type: 'datetime', precision: 3, default: () => 'CURRENT_TIMESTAMP(3)' },
  },
  indices: [{ name: 'idx_recovery_decision_reset', columns: ['reset_id', 'id'] }],
  foreignKeys: [{ target: 'learning_data_resets', columnNames: ['reset_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' }],
});
