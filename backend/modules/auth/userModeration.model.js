import { LessThan } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { ensureResetSchema } from '../learning-data/learningDataReset.js';
import { ensureUsersTable, moderationState } from './auth.model.js';
import { UserModerationEvents } from './auth.entities.js';
import { isSuperAdminEmail } from './auth.service.js';
import { User } from './user.entity.js';

const HISTORY_PAGE_SIZE = 25;

function fail(message, statusCode = 409) {
  throw Object.assign(new Error(message), { statusCode });
}

function ensureEligible(account) {
  if (!account) fail('Account not found.', 404);
  if (account.role === 'superadmin' || isSuperAdminEmail(account.email)) fail('The administrator account is protected.', 403);
}

export function planModerationChange(account, { action, restrictions }, now) {
  ensureEligible(account);
  if (action === 'restore') {
    if (!account.deletedAt) fail('This account is already active.');
    return { deletedAt: null };
  }
  if (account.deletedAt) fail('Reinstate this account before making other changes.');
  if (action === 'flag') {
    if (account.flaggedAt) fail('This account is already flagged.');
    return { flaggedAt: now };
  }
  if (action === 'clear_flag') {
    if (!account.flaggedAt) fail('This account has no flag to clear.');
    return { flaggedAt: null };
  }
  if (action === 'delete') {
    if (!account.flaggedAt) fail('Flag this account before deleting it.');
    return { deletedAt: now, sessionVersion: (account.sessionVersion || 0) + 1 };
  }
  if (action === 'revoke_sessions') return { sessionVersion: (account.sessionVersion || 0) + 1 };
  if (action === 'set_restrictions') {
    const changes = {};
    for (const [portal, { restricted, until }] of Object.entries(restrictions)) {
      if (until && until <= now) fail('Restriction end times must be in the future.', 400);
      changes[`${portal}Restricted`] = restricted;
      changes[`${portal}RestrictedUntil`] = until;
    }
    return changes;
  }
  fail('Choose a valid moderation action.', 400);
}

export async function getUserModeration(userId, beforeId) {
  await ensureUsersTable();
  await ensureResetSchema();
  const source = await getDataSource('auth');
  return source.transaction('REPEATABLE READ', async (manager) => {
    const account = await manager.getRepository(User).findOneBy({ id: userId });
    ensureEligible(account);
    const events = await manager.getRepository(UserModerationEvents).find({
      where: { userId, ...(beforeId && { id: LessThan(beforeId) }) },
      order: { id: 'DESC' },
      take: HISTORY_PAGE_SIZE + 1,
    });
    const page = events.slice(0, HISTORY_PAGE_SIZE);
    const [profileDeletion] = account.deletedAt
      ? await manager.query('SELECT id, purge_at AS deadline FROM learning_data_resets WHERE active_profile_user_id = ?', [userId])
      : [];
    return { state: moderationState(account), profileDeletion: profileDeletion || null, events: page,
      beforeId: events.length > HISTORY_PAGE_SIZE ? page.at(-1).id : null };
  });
}

export async function updateUserModeration(userId, actor, command) {
  await ensureUsersTable();
  if (command.action === 'restore') await ensureResetSchema();
  const source = await getDataSource('auth');
  return source.transaction(async (manager) => {
    const users = manager.getRepository(User);
    const account = await users.findOne({ where: { id: userId }, lock: { mode: 'pessimistic_write' } });
    ensureEligible(account);
    const before = moderationState(account);
    if (command.version !== before.version) fail('This account changed. Reload the account and try again.');
    if (command.action === 'restore') {
      const [profileDeletion] = await manager.query('SELECT id FROM learning_data_resets WHERE active_profile_user_id = ?', [userId]);
      if (profileDeletion || account.email.endsWith('@profile-reset.invalid')) fail('Use the Profile queue in Recovery with a verified Tawk case.');
    }

    const now = new Date();
    const changes = { ...planModerationChange(account, command, now), moderationVersion: before.version + 1 };
    const after = moderationState({ ...account, ...changes });
    await users.update({ id: userId }, changes);
    const event = {
      userId,
      actorId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: command.action,
      reason: command.reason,
      before,
      after,
      createdAt: now,
    };
    const inserted = await manager.getRepository(UserModerationEvents).insert(event);
    return { state: after, event: { ...event, id: inserted.identifiers[0].id } };
  });
}
