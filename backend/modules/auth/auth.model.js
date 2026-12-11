import crypto from 'node:crypto';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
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
  await ensureTables('auth', ['users', 'user_profiles', 'password_resets']);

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

export async function getDashboardMediaOwnerId(user) {
  if (user.role === 'superadmin') return user.id;
  const owner = await (await getUsers()).findOne({
    select: { id: true },
    where: { email: env.superAdminEmail, role: 'superadmin' },
  });
  if (!owner) throw Object.assign(new Error('The dashboard media library is temporarily unavailable.'), { statusCode: 503 });
  return owner.id;
}

export async function createLocalUser({ name, email, phoneCode = '+92', phone = '', passwordHash }) {
  const users = await getUsers();
  const result = await users.insert({
    ...scalarFields({ name: name.trim(), email: email.trim(), phoneCode: phoneCode || '+92', phone: phone.trim(), passwordHash }),
    authProvider: 'local', role: 'student', emailVerified: true, lastLoginAt: () => 'CURRENT_TIMESTAMP',
  });
  return findUserById(result.identifiers[0].id);
}

export async function upsertGoogleUser({ googleId, email, name, avatarUrl }) {
  const users = await getUsers();
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await users.createQueryBuilder('user')
    .addSelect('user.googleId')
    .where('user.googleId = :googleId OR LOWER(user.email) = :normalizedEmail', scalarFields({ googleId, normalizedEmail }))
    .orderBy('(user.googleId = :googleId)', 'DESC')
    .limit(1).getOne();

  if (existing) {
    if (existing.role === 'superadmin' &&
        (!isSuperAdminEmail(existing.email) || !isSuperAdminEmail(email) ||
          (existing.googleId && existing.googleId !== googleId))) return null;
    const nextProvider =
      existing.authProvider === 'local' ? 'both' : existing.authProvider || 'google';
    await users.update({ id: existing.id }, {
      ...scalarFields({ googleId, ...(avatarUrl != null && { avatarUrl }), ...(name && { name }) }),
      authProvider: nextProvider, emailVerified: true, lastLoginAt: () => 'CURRENT_TIMESTAMP',
    });
    return findUserById(existing.id);
  }

  const assignedRole = isSuperAdminEmail(email) ? 'superadmin' : 'student';
  const inserted = await users.insert({
    ...scalarFields({ name: name.trim(), email: email.trim(), googleId, avatarUrl }),
    authProvider: 'google', role: assignedRole, emailVerified: true, lastLoginAt: () => 'CURRENT_TIMESTAMP',
  });
  return findUserById(inserted.identifiers[0].id);
}

export async function markUserLastLogin(userId) {
  const id = Number(userId);
  if (!Number.isSafeInteger(id) || id < 1) return;
  await (await getUsers()).update({ id }, { lastLoginAt: () => 'CURRENT_TIMESTAMP' });
}

const VALID_USER_ROLES = new Set(['student', 'superadmin']);
const VALID_AUTH_PROVIDERS = new Set(['local', 'google', 'both']);
const ACTIVITY_WINDOW_HOURS = new Map([
  ['24h', 24],
  ['7d', 24 * 7],
  ['30d', 24 * 30],
]);
const USER_SORT_OPTIONS = new Map([
  ['recent_login', [['user.lastLoginAt', 'DESC'], ['user.id', 'DESC']]],
  ['newest', [['user.createdAt', 'DESC'], ['user.id', 'DESC']]],
  ['oldest', [['user.createdAt', 'ASC'], ['user.id', 'ASC']]],
  ['name_asc', [['user.name', 'ASC'], ['user.id', 'ASC']]],
]);

/**
 * Lists users for Super Admin with server-side search, role/provider/activity filters, sorting, and pagination.
 */
export async function listAdminUsers({
  search = '',
  role = 'all',
  provider = 'all',
  activity = 'logged_in',
  sort = 'recent_login',
  page = 1,
  pageSize = 10,
} = {}) {
  await ensureUsersTable();
  const users = await getUsers();

  const safePageSize = Math.min(Math.max(Number(pageSize) || 10, 1), 50);
  const requestedPage = Math.max(Number(page) || 1, 1);
  const requestedAt = Date.now();
  const activityCutoff = (period) => new Date(requestedAt - ACTIVITY_WINDOW_HOURS.get(period) * 3_600_000);

  const qb = users.createQueryBuilder('user').select([
    'user.id',
    'user.name',
    'user.email',
    'user.phoneCode',
    'user.phone',
    'user.avatarUrl',
    'user.authProvider',
    'user.role',
    'user.emailVerified',
    'user.lastLoginAt',
    'user.createdAt',
  ]);

  const cleanSearch = String(search || '').trim().toLowerCase().slice(0, 120);
  if (cleanSearch) {
    qb.andWhere(
      '(LOWER(user.name) LIKE :q OR LOWER(user.email) LIKE :q OR LOWER(COALESCE(user.phone, \'\')) LIKE :q)',
      { q: `%${cleanSearch}%` }
    );
  }

  if (VALID_USER_ROLES.has(role)) {
    qb.andWhere('user.role = :role', { role });
  }

  if (VALID_AUTH_PROVIDERS.has(provider)) {
    qb.andWhere('user.authProvider = :provider', { provider });
  }

  if (activity === 'logged_in') {
    qb.andWhere('user.lastLoginAt IS NOT NULL');
  } else if (ACTIVITY_WINDOW_HOURS.has(activity)) {
    qb.andWhere('user.lastLoginAt >= :cutoff', { cutoff: activityCutoff(activity) });
  }

  const orderPairs = USER_SORT_OPTIONS.get(sort) || USER_SORT_OPTIONS.get('recent_login');
  orderPairs.forEach(([col, dir], idx) => {
    if (idx === 0) qb.orderBy(col, dir);
    else qb.addOrderBy(col, dir);
  });

  const total = await qb.getCount();
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(requestedPage, totalPages);

  const rows = await qb
    .offset((safePage - 1) * safePageSize)
    .limit(safePageSize)
    .getMany();

  const source = await getDataSource('auth');
  const [summaryRow] = await source.query(
    `SELECT
       COUNT(*) AS totalUsers,
       SUM(last_login_at IS NOT NULL) AS loggedInUsers,
       SUM(last_login_at >= ?) AS activeLast24h,
       SUM(last_login_at >= ?) AS activeLast7d,
       SUM(last_login_at >= ?) AS activeLast30d,
       SUM(role = 'student') AS students,
       SUM(role = 'superadmin') AS admins
     FROM users`,
    [activityCutoff('24h'), activityCutoff('7d'), activityCutoff('30d')],
  );

  return {
    items: rows.map((row) => ({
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
    })),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    summary: {
      totalUsers: Number(summaryRow?.totalUsers || 0),
      loggedInUsers: Number(summaryRow?.loggedInUsers || 0),
      activeLast24h: Number(summaryRow?.activeLast24h || 0),
      activeLast7d: Number(summaryRow?.activeLast7d || 0),
      activeLast30d: Number(summaryRow?.activeLast30d || 0),
      students: Number(summaryRow?.students || 0),
      admins: Number(summaryRow?.admins || 0),
    },
  };
}

export async function createPasswordResetRequest(userId) {
  const source = await getDataSource('auth');
  const resetToken = crypto.randomBytes(32).toString('hex');
  await source.getRepository('password_resets').insert({
    ...scalarFields({ user_id: userId, reset_token: resetToken }),
    expires_at: () => 'DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 1 HOUR)',
  });
  return resetToken;
}

export { sanitizePublicUser };
