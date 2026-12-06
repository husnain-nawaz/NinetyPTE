import crypto from 'node:crypto';
import { getDatabase, getDataSource } from '../../config/database.js';
import { env } from '../../config/env.js';
import { User } from './user.entity.js';
import {
  hashPassword,
  isSuperAdminEmail,
  verifyPassword,
} from './auth.service.js';

function sanitizePublicUser(row) {
  if (!row || (row.role === 'superadmin' && !isSuperAdminEmail(row.email))) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phoneCode: row.phoneCode || '+92',
    phone: row.phone || '',
    avatarUrl: row.avatarUrl || null,
    authProvider: row.authProvider || 'local',
    role: row.role || 'student',
    emailVerified: Boolean(row.emailVerified),
    lastLoginAt: row.lastLoginAt || null,
    createdAt: row.createdAt || null,
  };
}

const getAuthPool = () => getDatabase('auth');
const getUsers = async () => (await getDataSource('auth')).getRepository(User);
let authSchemaReady;

export function ensureUsersTable() {
  authSchemaReady ??= initializeUsers().catch((error) => {
    authSchemaReady = undefined;
    throw error;
  });
  return authSchemaReady;
}

/**
 * Creates `users`, `user_profiles`, and `password_resets` tables in the Auth DB and ensures Super Admin exists.
 */
async function initializeUsers() {
  const pool = getAuthPool();

  await pool.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(190) NOT NULL UNIQUE,
      phone_code VARCHAR(16) NULL,
      phone VARCHAR(40) NULL,
      password_hash VARCHAR(255) NULL,
      auth_provider ENUM('local', 'google', 'both') NOT NULL DEFAULT 'local',
      google_id VARCHAR(128) NULL UNIQUE,
      avatar_url VARCHAR(512) NULL,
      role ENUM('student', 'superadmin') NOT NULL DEFAULT 'student',
      email_verified TINYINT(1) NOT NULL DEFAULT 0,
      last_login_at TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.run(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id INT UNSIGNED NOT NULL PRIMARY KEY,
      active_track ENUM('academic', 'core') NOT NULL DEFAULT 'academic',
      target_score VARCHAR(32) NOT NULL DEFAULT '69 - 88',
      exam_countdown_at DATETIME NULL,
      preferred_language VARCHAR(24) NOT NULL DEFAULT 'en',
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_user_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.run(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      reset_token VARCHAR(128) NOT NULL UNIQUE,
      expires_at DATETIME NOT NULL,
      used_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  if (!env.superAdminEmail) {
    console.warn('[NinetyPTE Auth] Set a valid SUPER_ADMIN_EMAIL to enable Super Admin access.');
    return;
  }

  const users = await getUsers();
  const existingAdmin = await users.createQueryBuilder('user')
    .addSelect('user.passwordHash')
    .where('LOWER(user.email) = :email', { email: env.superAdminEmail })
    .getOne();
  if (existingAdmin && (existingAdmin.role !== 'superadmin' || !isSuperAdminEmail(existingAdmin.email))) {
    console.warn('[NinetyPTE Auth] SUPER_ADMIN_EMAIL conflicts with an existing account. Set an unused email to create a new Super Admin.');
    return;
  }
  const initialPassword = env.superAdminInitialPassword;
  const hasStrongInitialPassword = initialPassword.length >= 16 && initialPassword.length <= 256;
  if (initialPassword && !hasStrongInitialPassword) {
    console.warn('[NinetyPTE Auth] SUPER_ADMIN_INITIAL_PASSWORD must be between 16 and 256 characters.');
  }
  if (!existingAdmin && hasStrongInitialPassword) {
    await users.createQueryBuilder().insert().into(User).values({
      name: 'Super Admin', email: env.superAdminEmail, passwordHash: hashPassword(initialPassword),
      authProvider: 'local', role: 'superadmin', emailVerified: true,
    }).orIgnore().execute();
  } else if (existingAdmin?.role === 'superadmin') {
    const usesLegacyDefault = verifyPassword('12345678', existingAdmin.passwordHash);
    if (usesLegacyDefault || (!existingAdmin.passwordHash && hasStrongInitialPassword)) {
      await users.createQueryBuilder().update(User)
        .set({ passwordHash: hasStrongInitialPassword ? hashPassword(initialPassword) : null })
        .where('id = :id AND password_hash <=> :previousHash', { id: existingAdmin.id, previousHash: existingAdmin.passwordHash })
        .execute();
    }
  }
}

export async function findUserByEmailWithSecret(email) {
  const users = await getUsers();
  return users.createQueryBuilder('user')
    .addSelect(['user.passwordHash', 'user.googleId'])
    .where('LOWER(user.email) = :email', { email: String(email || '').trim().toLowerCase() })
    .getOne();
}

export async function findUserById(userId) {
  const id = Number(userId);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return sanitizePublicUser(await (await getUsers()).findOneBy({ id }));
}

export async function createLocalUser({ name, email, phoneCode = '+92', phone = '', passwordHash }) {
  const pool = getAuthPool();
  const [result] = await pool.run(
    `INSERT INTO users (name, email, phone_code, phone, password_hash, auth_provider, role, email_verified, last_login_at)
     VALUES (?, ?, ?, ?, ?, 'local', 'student', 1, CURRENT_TIMESTAMP)`,
    [name.trim(), email.trim(), phoneCode || '+92', phone.trim(), passwordHash]
  );
  return findUserById(result.insertId);
}

export async function upsertGoogleUser({ googleId, email, name, avatarUrl }) {
  const pool = getAuthPool();
  const normalizedLower = email.trim().toLowerCase();

  const [existingRows] = await pool.run(
    `SELECT id, email, google_id AS googleId, auth_provider AS authProvider, role
     FROM users WHERE google_id = ? OR LOWER(email) = ? ORDER BY (google_id = ?) DESC LIMIT 1`,
    [googleId, normalizedLower, googleId]
  );

  if (existingRows.length > 0) {
    const existing = existingRows[0];
    if (existing.role === 'superadmin' &&
        (!isSuperAdminEmail(existing.email) || !isSuperAdminEmail(email) ||
          (existing.googleId && existing.googleId !== googleId))) return null;
    const nextProvider =
      existing.authProvider === 'local' ? 'both' : existing.authProvider || 'google';
    await pool.run(
      `UPDATE users
       SET google_id = ?,
           avatar_url = COALESCE(?, avatar_url),
           name = COALESCE(NULLIF(?, ''), name),
           auth_provider = ?,
           email_verified = 1,
           last_login_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [googleId, avatarUrl, name, nextProvider, existing.id]
    );
    return findUserById(existing.id);
  }

  const assignedRole = isSuperAdminEmail(email) ? 'superadmin' : 'student';
  const [inserted] = await pool.run(
    `INSERT INTO users (name, email, google_id, avatar_url, auth_provider, role, email_verified, last_login_at)
     VALUES (?, ?, ?, ?, 'google', ?, 1, CURRENT_TIMESTAMP)`,
    [name.trim(), email.trim(), googleId, avatarUrl, assignedRole]
  );
  return findUserById(inserted.insertId);
}

export async function markUserLastLogin(userId) {
  const id = Number(userId);
  if (!Number.isSafeInteger(id) || id < 1) return;
  await (await getUsers()).update({ id }, { lastLoginAt: () => 'CURRENT_TIMESTAMP' });
}

export async function createPasswordResetRequest(userId) {
  const pool = getAuthPool();
  const resetToken = crypto.randomBytes(32).toString('hex');
  await pool.run(
    `INSERT INTO password_resets (user_id, reset_token, expires_at)
     VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 1 HOUR))`,
    [userId, resetToken]
  );
  return resetToken;
}

export { sanitizePublicUser };
