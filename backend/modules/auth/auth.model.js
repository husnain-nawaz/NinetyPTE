import crypto from 'node:crypto';
import { IsNull } from 'typeorm';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { env } from '../../config/env.js';
import { isPortalRestricted } from '../../shared/accountAccess.js';
import { accountKeyFromNumber, accountNumberFor } from '../../shared/accountNumber.js';
import { APEX_PANEL_NAME, APEX_PANEL_PROFILE_PATH } from '../../shared/apexPanel.js';
import { SIGNUP_REFERRAL_PREFIX } from '../../shared/referralRewards.js';
import { ensureDashboardRoleTables } from '../roles/roles.model.js';
import { ensureSupportTables } from '../support/supportAccess.js';
import { User } from './user.entity.js';
import { dateFromEpoch, getDirectorySummaries, matchDirectorySegment } from './userDirectoryData.js';
import {
  hashPassword,
  isSuperAdminEmail,
  verifyPassword,
} from './auth.service.js';

export function accountAccess(row) {
  return {
    dashboard: { restricted: Boolean(row.dashboardRestricted), until: row.dashboardRestrictedUntil || null },
    student: { restricted: Boolean(row.studentRestricted), until: row.studentRestrictedUntil || null },
  };
}

export function moderationState(row) {
  return { flaggedAt: row.flaggedAt || null, deletedAt: row.deletedAt || null, access: accountAccess(row), version: row.moderationVersion || 0 };
}

const DEFAULT_ADMIN_NAME = `${APEX_PANEL_NAME} Administrator`;

export function accountDisplayName({ role, name }) {
  return role === 'superadmin' && name === 'Super Admin' ? DEFAULT_ADMIN_NAME : name;
}

function accountIdentity(row) {
  const profilePhoto = row.role === 'superadmin' && row.profilePhotoKey;
  return {
    id: row.id,
    accountNumber: accountNumberFor(row),
    name: accountDisplayName(row),
    email: row.email,
    phoneCode: row.phoneCode || '+92',
    phone: row.phone || '',
    avatarUrl: profilePhoto ? `/api/auth${APEX_PANEL_PROFILE_PATH}/photo/${profilePhoto}` : row.avatarUrl || null,
    authProvider: row.authProvider || 'local',
    role: row.role || 'student',
    emailVerified: Boolean(row.emailVerified),
    profileRestarted: Boolean(row.profileRestarted),
    lastLoginAt: row.lastLoginAt || null,
    createdAt: row.createdAt || null,
  };
}

function sanitizePublicUser(row) {
  if (!row || row.deletedAt) return null;
  const isWebsiteOwner = row.role === 'superadmin' && isSuperAdminEmail(row.email);
  if (row.role === 'superadmin' && !isWebsiteOwner && !row.websiteAdministrator) return null;
  return { ...accountIdentity(row), access: accountAccess(row), sessionVersion: row.sessionVersion || 0,
    isWebsiteOwner, audioPrivacy: row.audioPrivacy ?? null };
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
  await ensureTables('auth', ['users', 'user_profiles', 'password_resets', 'user_moderation_events']);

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
      name: DEFAULT_ADMIN_NAME, email: env.superAdminEmail, passwordHash: hashPassword(initialPassword),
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
  const row = await readWithSchemaRecovery(async () => (await getUsers()).findOneBy({ id }), ensureUsersTable);
  return sanitizePublicUser(row);
}

export async function updateCommunityAudioPrivacy(user, audioPrivacy, initializeOnly) {
  const users = await getUsers();
  const session = { id: user.id, sessionVersion: user.sessionVersion, deletedAt: IsNull() };
  await users.update({ ...session, ...(initializeOnly && { audioPrivacy: IsNull() }) }, { audioPrivacy });
  return users.findOne({ where: session, select: { id: true, audioPrivacy: true } });
}

const currentSuperAdmin = "id = :id AND role = 'superadmin' AND account_deleted_at IS NULL AND session_version = :sessionVersion";

function superAdminSessionParams({ id, sessionVersion }) {
  return { id, sessionVersion };
}

export async function findApexPanelProfile(user) {
  const row = await (await getUsers()).createQueryBuilder('user')
    .addSelect(['user.profileAddress', 'user.passwordHash'])
    .where(currentSuperAdmin, superAdminSessionParams(user))
    .getOne();
  const account = sanitizePublicUser(row);
  return account && {
    user: account,
    address: row.profileAddress || '',
    hasCustomPhoto: Boolean(row.profilePhotoKey),
    canChangePassword: Boolean(row.passwordHash),
  };
}

export async function updateApexPanelProfile(user, { name, phoneCode, phone, address, photo }) {
  await (await getUsers()).createQueryBuilder().update(User)
    .set(scalarFields({
      name, phoneCode, phone, profileAddress: address || null,
      ...(photo !== undefined && { profilePhoto: photo, profilePhotoKey: photo ? crypto.randomUUID() : null }),
    }))
    .where(currentSuperAdmin, superAdminSessionParams(user))
    .execute();
  return findApexPanelProfile(user);
}

export async function findApexPanelProfilePhoto(user, photoKey) {
  const row = await (await getUsers()).createQueryBuilder('user')
    .select(['user.id', 'user.profilePhoto'])
    .where(`${currentSuperAdmin} AND profile_photo_key = :photoKey`, { ...superAdminSessionParams(user), photoKey })
    .getOne();
  return row?.profilePhoto || null;
}

export async function updateApexPanelPassword(user, currentHash, passwordHash) {
  const result = await (await getUsers()).createQueryBuilder().update(User)
    .set({ passwordHash, sessionVersion: () => 'session_version + 1' })
    .where(`${currentSuperAdmin} AND password_hash = :currentHash`, { ...superAdminSessionParams(user), currentHash })
    .execute();
  return result.affected === 1;
}

export async function getDashboardMediaOwnerId(user) {
  if (user.isWebsiteOwner) return user.id;
  const owner = await (await getUsers()).findOne({
    select: { id: true },
    where: { email: env.superAdminEmail, role: 'superadmin' },
  });
  if (!owner) throw Object.assign(new Error('The dashboard media library is temporarily unavailable.'), { statusCode: 503 });
  return owner.id;
}

function websiteAdministratorDetails(row) {
  const { id, accountNumber, name, email } = accountIdentity(row);
  return { id, accountNumber, name, email, version: row.moderationVersion };
}

function administratorChangeError(message, statusCode = 409) {
  return Object.assign(new Error(message), { statusCode });
}

function checkAdministratorTarget(row, enabled) {
  if (!row || row.deletedAt) throw administratorChangeError('Active account not found.', 404);
  if (isSuperAdminEmail(row.email)) throw administratorChangeError('The website owner is protected.', 403);
  if (enabled && row.role !== 'student') throw administratorChangeError('This account already has administrator status.');
  if (enabled && isPortalRestricted({ access: accountAccess(row) }, 'dashboard')) {
    throw administratorChangeError('Lift the account’s ApexPanel restriction before granting access.');
  }
  if (!enabled && (row.role !== 'superadmin' || !row.websiteAdministrator)) {
    throw administratorChangeError('This account has no assigned administrator access.');
  }
}

export async function listWebsiteAdministrators() {
  const rows = await (await getUsers()).createQueryBuilder('user')
    .where("user.role = 'superadmin' AND user.websiteAdministrator = TRUE AND user.deletedAt IS NULL")
    .orderBy('user.name', 'ASC').addOrderBy('user.id', 'ASC').getMany();
  return rows.filter(({ email }) => !isSuperAdminEmail(email)).map(websiteAdministratorDetails);
}

export async function findWebsiteAdministratorCandidate(email) {
  const row = await (await getUsers()).findOneBy({ email });
  checkAdministratorTarget(row, true);
  return websiteAdministratorDetails(row);
}

export async function setWebsiteAdministrator(owner, id, { enabled, version }) {
  const source = await getDataSource('auth');
  return source.transaction(async (manager) => {
    const users = manager.getRepository(User);
    const lock = { mode: 'pessimistic_write' };
    const actor = await users.findOne({ where: { id: owner.id }, lock });
    if (!actor || actor.deletedAt || actor.sessionVersion !== owner.sessionVersion ||
        actor.role !== 'superadmin' || !isSuperAdminEmail(actor.email)) {
      throw administratorChangeError('Your session has changed. Please sign in again.', 401);
    }
    const row = await users.findOne({ where: { id }, lock });
    checkAdministratorTarget(row, enabled);
    if (row.moderationVersion !== version) throw administratorChangeError('The account changed. Reload it and try again.');
    const changes = {
      role: enabled ? 'superadmin' : 'student',
      websiteAdministrator: enabled,
      sessionVersion: row.sessionVersion + 1,
      moderationVersion: version + 1,
    };
    await users.update({ id }, changes);
    return websiteAdministratorDetails({ ...row, ...changes });
  });
}

async function insertSignupUser(account, referral) {
  const users = await getUsers();
  // Older links start with a numeric account ID. Use a separate prefix for codes issued at signup.
  const row = { ...account, ...referral, audioPrivacy: false, referralCode: `${SIGNUP_REFERRAL_PREFIX}${crypto.randomBytes(8).toString('hex').toUpperCase()}` };
  if (!referral?.referrerUserId) return users.insert(row);

  return users.manager.transaction(async (manager) => {
    const [owner] = await manager.query(`SELECT referral_first_used_at AS firstUsedAt FROM users
      WHERE id = ? AND account_deleted_at IS NULL FOR UPDATE`, [referral.referrerUserId]);
    if (!owner) throw Object.assign(new Error('This referral link is no longer available.'), { statusCode: 400 });
    const signup = await manager.getRepository(User).insert(row);
    if (!owner.firstUsedAt) await manager.query('UPDATE users SET referral_first_used_at = UTC_TIMESTAMP(3) WHERE id = ?', [referral.referrerUserId]);
    return signup;
  });
}

export async function createLocalUser({ name, email, phoneCode = '+92', phone = '', passwordHash, referral = {} }) {
  const result = await insertSignupUser({
    ...scalarFields({ name: name.trim(), email: email.trim(), phoneCode: phoneCode || '+92', phone: phone.trim(), passwordHash }),
    authProvider: 'local', role: 'student', emailVerified: true, sessionVersion: 1, lastLoginAt: () => 'CURRENT_TIMESTAMP',
  }, referral);
  return readNewAccountSession(result.identifiers[0].id);
}

async function readNewAccountSession(id) {
  const account = await findUserById(id);
  return account?.sessionVersion === 1 ? account : null;
}

// Call while holding the user's write lock. Return only the generation issued by this login.
async function rotateLoginSession(users, row, fields = {}) {
  const changes = { ...fields, lastLoginAt: new Date(), sessionVersion: row.sessionVersion + 1 };
  await users.update(row.id, changes);
  return sanitizePublicUser({ ...row, ...changes });
}

export async function startPasswordSession(userId, verifiedPasswordHash) {
  const source = await getDataSource('auth');
  return source.transaction('READ COMMITTED', async (manager) => {
    const users = manager.getRepository(User);
    const row = await users.createQueryBuilder('user').addSelect('user.passwordHash')
      .where('user.id = :userId', { userId }).setLock('pessimistic_write').getOne();
    if (!sanitizePublicUser(row) || row.passwordHash !== verifiedPasswordHash) return null;
    return rotateLoginSession(users, row);
  });
}

async function findGoogleLoginAccount(users, googleId, normalizedEmail) {
  const matches = await users.createQueryBuilder('user')
    .addSelect('user.googleId')
    .where('user.googleId = :googleId OR LOWER(user.email) = :normalizedEmail', scalarFields({ googleId, normalizedEmail }))
    .orderBy('(user.googleId = :googleId)', 'DESC')
    .limit(2).getMany();
  return matches.find((account) => account.deletedAt) ?? matches[0];
}

function startGoogleSession(users, existing, { googleId, normalizedEmail, name, avatarUrl }) {
  if (existing.deletedAt) return null;
  return users.manager.transaction('READ COMMITTED', async (manager) => {
    const accounts = manager.getRepository(User);
    const row = await accounts.createQueryBuilder('user').addSelect('user.googleId')
      .where('user.id = :id', { id: existing.id }).setLock('pessimistic_write').getOne();
    if (!sanitizePublicUser(row) || (row.googleId !== googleId && row.email.trim().toLowerCase() !== normalizedEmail)) return null;
    if (row.role === 'superadmin') {
      const allowed = isSuperAdminEmail(row.email)
        ? isSuperAdminEmail(normalizedEmail) && (!row.googleId || row.googleId === googleId)
        : row.websiteAdministrator && row.googleId === googleId;
      if (!allowed) return null;
    }
    return rotateLoginSession(accounts, row, scalarFields({
      googleId,
      ...(avatarUrl != null && { avatarUrl }),
      ...(name && row.role !== 'superadmin' && { name }),
      authProvider: row.authProvider === 'local' ? 'both' : row.authProvider || 'google',
      emailVerified: true,
    }));
  });
}

export async function upsertGoogleUser({ googleId, email, name, avatarUrl }, resolveReferral) {
  const users = await getUsers();
  const normalizedEmail = email.trim().toLowerCase();
  const profile = { googleId, normalizedEmail, name, avatarUrl };
  const existing = await findGoogleLoginAccount(users, googleId, normalizedEmail);
  if (existing) return startGoogleSession(users, existing, profile);

  const assignedRole = isSuperAdminEmail(email) ? 'superadmin' : 'student';
  const referral = assignedRole === 'student' ? await resolveReferral?.() : {};
  try {
    const inserted = await insertSignupUser({
      ...scalarFields({ name: name.trim(), email: email.trim(), googleId, avatarUrl }),
      authProvider: 'google', role: assignedRole, emailVerified: true, sessionVersion: 1, lastLoginAt: () => 'CURRENT_TIMESTAMP',
    }, referral);
    return readNewAccountSession(inserted.identifiers[0].id);
  } catch (error) {
    if ((error.driverError?.code ?? error.code) !== 'ER_DUP_ENTRY') throw error;
    const created = await findGoogleLoginAccount(users, googleId, normalizedEmail);
    if (!created) throw error;
    return startGoogleSession(users, created, profile);
  }
}

export async function revokeLoginSession(id, sessionVersion) {
  await (await getUsers()).createQueryBuilder().update(User).set({ sessionVersion: () => 'session_version + 1' })
    .where('id = :id AND account_deleted_at IS NULL AND session_version = :sessionVersion', { id, sessionVersion }).execute();
}

const STAFF_ACCOUNT = `(EXISTS (SELECT 1 FROM dashboard_role_assignments assignment WHERE assignment.user_id = user.id)
  OR EXISTS (SELECT 1 FROM support_agents agent WHERE agent.user_id = user.id AND agent.active = 1))`;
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

const directoryColumns = [
  'user.id', 'user.accountNumberKey', 'user.name', 'user.email', 'user.phoneCode', 'user.phone', 'user.avatarUrl',
  'user.authProvider', 'user.role', 'user.emailVerified',
];
const moderationColumns = [
  'user.flaggedAt', 'user.deletedAt', 'user.dashboardRestricted', 'user.dashboardRestrictedUntil',
  'user.studentRestricted', 'user.studentRestrictedUntil', 'user.moderationVersion',
];

function directoryAccount(row, raw, includeModeration) {
  return {
    ...accountIdentity(row),
    lastLoginAt: dateFromEpoch(raw.last_login_epoch),
    createdAt: dateFromEpoch(raw.created_epoch),
    isStaff: row.role === 'student' && Boolean(Number(raw?.is_staff)),
    ...(includeModeration && { moderation: moderationState(row) }),
  };
}

function selectDirectoryDetails(qb) {
  // Convert TIMESTAMP in MySQL so the database session time zone is respected.
  return qb.addSelect(STAFF_ACCOUNT, 'is_staff')
    .addSelect('UNIX_TIMESTAMP(user.lastLoginAt)', 'last_login_epoch')
    .addSelect('UNIX_TIMESTAMP(user.createdAt)', 'created_epoch');
}

export function parseDirectoryAccountId(value) {
  const id = Number(value);
  return typeof value === 'string' && /^\d+$/.test(value) && id > 0 && id <= 0xffffffff ? id : null;
}

export async function findDirectoryAccount(id, includeModeration) {
  await Promise.all([ensureUsersTable(), ensureDashboardRoleTables(), ensureSupportTables()]);
  const qb = (await getUsers()).createQueryBuilder('user')
    .select(directoryColumns)
    .where('user.id = :id', { id });
  if (includeModeration) qb.addSelect(moderationColumns);
  else qb.andWhere('user.deletedAt IS NULL');
  const { entities: [row], raw: [raw] } = await selectDirectoryDetails(qb).getRawAndEntities();
  return row ? directoryAccount(row, raw, includeModeration) : null;
}

// Learning and billing can run on separate MySQL servers from auth. Scan account
// IDs in sorted batches only for filters that need those sources.
async function segmentPage(qb, segment, now, requestedPage, pageSize) {
  const batchSize = 200;
  let total = 0;
  let lastPageIds = [];
  const requestedIds = [];
  for (let offset = 0; ; offset += batchSize) {
    const rows = await qb.clone().select('user.id', 'id').offset(offset).limit(batchSize).getRawMany();
    if (!rows.length) break;
    const ids = rows.map(({ id }) => id);
    const matches = await matchDirectorySegment(ids, segment, now);
    for (const id of ids) {
      if (!matches.has(id)) continue;
      const page = Math.floor(total / pageSize) + 1;
      if (total % pageSize === 0) lastPageIds = [];
      if (page === requestedPage) requestedIds.push(id);
      lastPageIds.push(id);
      total += 1;
    }
    if (rows.length < batchSize) break;
  }
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const ids = requestedPage <= totalPages ? requestedIds : lastPageIds;
  return { total, ids, totalPages, safePage: Math.min(requestedPage, totalPages) };
}

export async function listAdminUsers({
  search = '',
  role = 'all',
  provider = 'all',
  activity = 'all',
  sort = 'recent_login',
  page = 1,
  pageSize = 10,
  deleted = false,
  includeModeration = false,
  includeBilling = false,
  status = 'all',
  segment = '',
} = {}) {
  await ensureUsersTable();
  await Promise.all([ensureDashboardRoleTables(), ensureSupportTables()]);
  const users = await getUsers();

  const safePageSize = Math.min(Math.max(Math.trunc(Number(pageSize)) || 10, 1), 50);
  const requestedPage = Math.max(Math.trunc(Number(page)) || 1, 1);
  const requestedAt = Date.now();
  const activityCutoff = (period) => requestedAt / 1000 - ACTIVITY_WINDOW_HOURS.get(period) * 3600;

  const qb = users.createQueryBuilder('user').select(directoryColumns)
    .andWhere(deleted ? 'user.deletedAt IS NOT NULL' : 'user.deletedAt IS NULL');
  if (includeModeration) qb.addSelect(moderationColumns);
  if (includeModeration && status === 'flagged') qb.andWhere('user.flaggedAt IS NOT NULL');
  if (includeModeration && status === 'restricted') {
    qb.andWhere(`((user.dashboardRestricted = 1 AND (user.dashboardRestrictedUntil IS NULL OR user.dashboardRestrictedUntil > :now))
      OR (user.studentRestricted = 1 AND (user.studentRestrictedUntil IS NULL OR user.studentRestrictedUntil > :now)))`, { now: new Date(requestedAt) });
  }

  const cleanSearch = String(search || '').trim().toLowerCase().slice(0, 120);
  if (cleanSearch) {
    const id = parseDirectoryAccountId(cleanSearch.replace(/^#/, ''));
    const accountKey = accountKeyFromNumber(cleanSearch);
    const q = `%${cleanSearch.replace(/[!%_]/g, '!$&')}%`;
    if (accountKey) qb.andWhere('(user.accountNumberKey = :accountKey OR (user.accountNumberKey IS NULL AND user.id = :accountKey))', { accountKey });
    else if (id && cleanSearch.startsWith('#')) qb.andWhere('user.id = :id', { id });
    else qb.andWhere(`(LOWER(user.name) LIKE :q ESCAPE '!' OR LOWER(user.email) LIKE :q ESCAPE '!'
      OR CONCAT(COALESCE(user.phoneCode, ''), COALESCE(user.phone, '')) LIKE :q ESCAPE '!'
      OR user.id = :id)`, { q, id });
  }

  if (role === 'superadmin') qb.andWhere('user.role = :role', { role });
  if (role === 'student' || role === 'staff') {
    qb.andWhere("user.role = 'student'").andWhere(role === 'staff' ? STAFF_ACCOUNT : `NOT ${STAFF_ACCOUNT}`);
  }

  if (VALID_AUTH_PROVIDERS.has(provider)) {
    qb.andWhere('user.authProvider = :provider', { provider });
  }

  if (activity === 'logged_in') {
    qb.andWhere('user.lastLoginAt IS NOT NULL');
  } else if (ACTIVITY_WINDOW_HOURS.has(activity)) {
    qb.andWhere('user.lastLoginAt >= FROM_UNIXTIME(:cutoff)', { cutoff: activityCutoff(activity) });
  }

  const orderPairs = USER_SORT_OPTIONS.get(sort) || USER_SORT_OPTIONS.get('recent_login');
  orderPairs.forEach(([col, dir], idx) => {
    if (idx === 0) qb.orderBy(col, dir);
    else qb.addOrderBy(col, dir);
  });

  const now = new Date(requestedAt);
  let total, totalPages, safePage;
  if (segment) {
    const page = await segmentPage(qb, segment, now, requestedPage, safePageSize);
    ({ total, totalPages, safePage } = page);
    if (page.ids.length) qb.andWhere('user.id IN (:...matchedIds)', { matchedIds: page.ids });
    else qb.andWhere('1 = 0');
  } else {
    total = await qb.getCount();
    totalPages = Math.max(1, Math.ceil(total / safePageSize));
    safePage = Math.min(requestedPage, totalPages);
    qb.offset((safePage - 1) * safePageSize).limit(safePageSize);
  }
  const { entities: rows, raw } = await selectDirectoryDetails(qb).getRawAndEntities();
  const details = await getDirectorySummaries(rows.map(({ id }) => id), includeBilling, now);

  const summaryRow = await users.createQueryBuilder('user')
    .select('COUNT(*)', 'totalUsers')
    .addSelect('SUM(user.lastLoginAt IS NOT NULL)', 'loggedInUsers')
    .addSelect('SUM(user.lastLoginAt >= FROM_UNIXTIME(:cutoff24h))', 'activeLast24h')
    .addSelect('SUM(user.lastLoginAt >= FROM_UNIXTIME(:cutoff7d))', 'activeLast7d')
    .addSelect('SUM(user.lastLoginAt >= FROM_UNIXTIME(:cutoff30d))', 'activeLast30d')
    .addSelect(`SUM(user.role = 'student' AND NOT ${STAFF_ACCOUNT})`, 'students')
    .addSelect("SUM(user.role = 'superadmin')", 'admins')
    .where('user.deletedAt IS NULL')
    .setParameters({
      cutoff24h: activityCutoff('24h'),
      cutoff7d: activityCutoff('7d'),
      cutoff30d: activityCutoff('30d'),
    })
    .getRawOne();

  return {
    items: rows.map((row, index) => ({
      ...directoryAccount(row, raw[index], includeModeration),
      learning: details.learning?.get(row.id) ?? null,
      ...(includeBilling && { plan: details.plans?.get(row.id) ?? null }),
    })),
    unavailable: details.unavailable || [],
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
