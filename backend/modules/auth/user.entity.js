import { EntitySchema } from 'typeorm';

export const User = new EntitySchema({
  name: 'User',
  tableName: 'users',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    name: { type: 'varchar', length: 120 },
    email: { type: 'varchar', length: 190, unique: true },
    phoneCode: { name: 'phone_code', type: 'varchar', length: 16, nullable: true },
    phone: { type: 'varchar', length: 40, nullable: true },
    passwordHash: { name: 'password_hash', type: 'varchar', length: 255, nullable: true, select: false },
    authProvider: { name: 'auth_provider', type: 'enum', enum: ['local', 'google', 'both'], default: 'local' },
    googleId: { name: 'google_id', type: 'varchar', length: 128, unique: true, nullable: true, select: false },
    avatarUrl: { name: 'avatar_url', type: 'varchar', length: 512, nullable: true },
    role: { type: 'enum', enum: ['student', 'superadmin'], default: 'student' },
    emailVerified: { name: 'email_verified', type: Boolean, default: false },
    lastLoginAt: { name: 'last_login_at', type: 'timestamp', nullable: true },
    createdAt: { name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    updatedAt: { name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP', select: false },
  },
});
