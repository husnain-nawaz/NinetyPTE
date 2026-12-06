import { EntitySchema } from 'typeorm';

export const User = new EntitySchema({
  name: 'User',
  tableName: 'users',
  columns: {
    id: { type: 'int', primary: true, unsigned: true, generated: 'increment' },
    name: { type: 'varchar', length: 120 },
    email: { type: 'varchar', length: 190, unique: true },
    phoneCode: { name: 'phone_code', type: 'varchar', length: 16, nullable: true },
    phone: { type: 'varchar', length: 40, nullable: true },
    passwordHash: { name: 'password_hash', type: 'varchar', length: 255, nullable: true, select: false },
    authProvider: { name: 'auth_provider', type: 'enum', enum: ['local', 'google', 'both'] },
    googleId: { name: 'google_id', type: 'varchar', length: 128, nullable: true, select: false },
    avatarUrl: { name: 'avatar_url', type: 'varchar', length: 512, nullable: true },
    role: { type: 'enum', enum: ['student', 'superadmin'] },
    emailVerified: { name: 'email_verified', type: Boolean },
    lastLoginAt: { name: 'last_login_at', type: 'timestamp', nullable: true },
    createdAt: { name: 'created_at', type: 'timestamp' },
  },
});
