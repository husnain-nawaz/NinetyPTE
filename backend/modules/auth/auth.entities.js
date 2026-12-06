import { EntitySchema } from 'typeorm';

export const UserProfiles = new EntitySchema({
  name: 'user_profiles',
  columns: {
    user_id: { type: 'int', unsigned: true, primary: true },
    active_track: { type: 'enum', enum: ['academic', 'core'], default: 'academic' },
    target_score: { type: 'varchar', length: 32, default: '69 - 88' },
    exam_countdown_at: { type: 'datetime', nullable: true },
    preferred_language: { type: 'varchar', length: 24, default: 'en' },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
  foreignKeys: [
    { name: 'fk_user_profiles_user', target: 'User', columnNames: ['user_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
  ],
});

export const PasswordResets = new EntitySchema({
  name: 'password_resets',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    reset_token: { type: 'varchar', length: 128, unique: true },
    expires_at: { type: 'datetime' },
    used_at: { type: 'datetime', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  foreignKeys: [
    { name: 'fk_password_resets_user', target: 'User', columnNames: ['user_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
  ],
});
