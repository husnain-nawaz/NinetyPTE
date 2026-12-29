import { In, IsNull, Not } from 'typeorm';
import { accountKeyFromNumber, accountNumberFor } from '../../shared/accountNumber.js';
import { isCustomRolePermission } from '../../shared/dashboardPermissions.js';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { User } from '../auth/user.entity.js';
import { ensureSupportTables, isActiveSupportAgent } from '../support/supportAccess.js';
import { SupportAgent } from '../support/support.entities.js';
import { setSupportAgentAssignment } from '../support/support.model.js';
import { BUILT_IN_DASHBOARD_ROLES, TAWK_SUPPORT_ROLE_KEY } from './builtInDashboardRoles.js';
import { DashboardRole, DashboardRoleAssignment } from './roles.entities.js';

const builtIns = new Map(BUILT_IN_DASHBOARD_ROLES.map((role) => [role.key, role]));
let schemaReady;

export function ensureDashboardRoleTables() {
  schemaReady ??= initializeDashboardRoles().catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

async function initializeDashboardRoles() {
  await ensureTables('auth', ['dashboard_roles', 'dashboard_role_assignments']);
  const roles = (await getDataSource('auth')).getRepository(DashboardRole);
  const installed = await roles.find({ select: { id: true, name: true, system_key: true }, where: { system_key: Not(IsNull()) } });
  const installedByKey = new Map(installed.map((role) => [role.system_key, role]));
  for (const { key, name, previousName, permissions } of BUILT_IN_DASHBOARD_ROLES) {
    const existing = installedByKey.get(key);
    const needsRename = previousName && (existing?.name === previousName || existing?.name.startsWith(`${previousName} (Built-in`));
    if (existing && !needsRename) continue;
    // Keep existing custom roles if they already use a built-in display name.
    for (let collision = 0; ; collision += 1) {
      const displayName = collision === 0 ? name : collision === 1 ? `${name} (Built-in)` : `${name} (Built-in ${collision})`;
      try {
        if (existing) await roles.update({ id: existing.id, name: existing.name }, { name: displayName });
        else await roles.insert({ name: displayName, permissions, system_key: key });
        break;
      } catch (error) {
        if (error.code !== 'ER_DUP_ENTRY') throw error;
        if (!existing && await roles.existsBy({ system_key: key })) break;
      }
    }
  }
}

async function getRoleSource() {
  await ensureDashboardRoleTables();
  return getDataSource('auth');
}

function roleDetails({ id, name, permissions, system_key }) {
  const definition = builtIns.get(system_key);
  return {
    id, name,
    permissions: system_key ? definition?.permissions ?? [] : permissions.filter(isCustomRolePermission),
    isSystem: Boolean(system_key),
    ...(system_key === TAWK_SUPPORT_ROLE_KEY && { isSupportRole: true }),
    ...(definition && { description: definition.description }),
  };
}

async function customRoleChanged(roles, id, result) {
  if (result.affected) return true;
  if (await roles.existsBy({ id, system_key: Not(IsNull()) })) {
    throw Object.assign(new Error('Permanent roles have fixed permissions and cannot be changed or deleted.'), { statusCode: 403 });
  }
  return false;
}

export async function withDashboardPermissions(user) {
  if (!user || user.role === 'superadmin') return user;
  const source = await getRoleSource();
  const assignedRoles = source.getRepository(DashboardRole).createQueryBuilder('role')
    .innerJoin(DashboardRoleAssignment, 'assignment', 'assignment.role_id = role.id')
    .where('assignment.user_id = :userId', { userId: user.id })
    .andWhere('role.trashed_at IS NULL')
    .getMany();
  const [roles, supportAgent] = await Promise.all([assignedRoles, isActiveSupportAgent(user.id)]);
  const permissions = new Set(roles.flatMap((role) => roleDetails(role).permissions).filter(isCustomRolePermission));
  if (supportAgent) permissions.add('support');
  return { ...user, dashboardPermissions: [...permissions].sort() };
}

export async function withSessionDashboardPermissions(user) {
  try {
    return await withDashboardPermissions(user);
  } catch (error) {
    console.error('[NinetyPTE Roles] Could not load dashboard permissions:', error.message);
    return user;
  }
}

export async function listDashboardRoles() {
  const source = await getRoleSource();
  const roles = await source.getRepository(DashboardRole).find({ where: { trashed_at: IsNull() }, order: { name: 'ASC' } });
  return roles.map(roleDetails);
}

export async function saveDashboardRole(id, details) {
  const source = await getRoleSource();
  const roles = source.getRepository(DashboardRole);
  if (!id) {
    const result = await roles.insert(details);
    return roleDetails({ id: result.identifiers[0].id, ...details });
  }
  const result = await roles.update({ id, trashed_at: IsNull(), system_key: IsNull() }, details);
  return await customRoleChanged(roles, id, result) ? roleDetails({ id, ...details }) : null;
}

export async function deleteDashboardRole(id) {
  const source = await getRoleSource();
  return source.transaction(async (manager) => {
    const roles = manager.getRepository(DashboardRole);
    const result = await roles.update({ id, trashed_at: IsNull(), system_key: IsNull() }, { trashed_at: new Date() });
    if (!await customRoleChanged(roles, id, result)) return false;
    await manager.getRepository(DashboardRoleAssignment).delete({ role_id: id });
    return true;
  });
}

export async function listTrashedDashboardRoles() {
  const source = await getRoleSource();
  const roles = await source.getRepository(DashboardRole).find({
    where: { trashed_at: Not(IsNull()), system_key: IsNull() }, order: { trashed_at: 'DESC' },
  });
  return roles.map((role) => ({ ...roleDetails(role), deletedAt: role.trashed_at }));
}

export async function restoreDashboardRole(id) {
  const source = await getRoleSource();
  const roles = source.getRepository(DashboardRole);
  const result = await roles.update({ id, trashed_at: Not(IsNull()), system_key: IsNull() }, { trashed_at: null });
  return customRoleChanged(roles, id, result);
}

export async function purgeDashboardRole(id) {
  const source = await getRoleSource();
  const roles = source.getRepository(DashboardRole);
  const result = await roles.delete({ id, trashed_at: Not(IsNull()), system_key: IsNull() });
  return customRoleChanged(roles, id, result);
}

export async function listDashboardRoleUsers(roleId, { search, page }) {
  const source = await getRoleSource();
  const role = await source.getRepository(DashboardRole).findOneBy({ id: roleId, trashed_at: IsNull() });
  if (!role) return null;

  const query = source.getRepository(User).createQueryBuilder('user')
    .where('user.role = :role AND user.deletedAt IS NULL', { role: 'student' });
  if (role.system_key === TAWK_SUPPORT_ROLE_KEY) {
    await ensureSupportTables();
    query.leftJoin(SupportAgent, 'assignment', 'assignment.user_id = user.id AND assignment.active = 1');
  } else {
    query.leftJoin(DashboardRoleAssignment, 'assignment', 'assignment.user_id = user.id AND assignment.role_id = :roleId', { roleId });
  }
  if (search) {
    const lookup = search.replace(/^#/, '');
    const accountKey = accountKeyFromNumber(lookup);
    const id = /^\d+$/.test(lookup) && Number(lookup) > 0 && Number(lookup) <= 0xffffffff ? Number(lookup) : null;
    if (accountKey) query.andWhere('(user.accountNumberKey = :accountKey OR (user.accountNumberKey IS NULL AND user.id = :accountKey))', { accountKey });
    else query.andWhere("(user.id = :id OR LOCATE(:search, CONCAT_WS(' ', user.name, user.email)) > 0)", { id, search });
  } else {
    query.andWhere('assignment.user_id IS NOT NULL');
  }

  const pageSize = 20;
  const items = await query.select(['user.id AS id', 'user.accountNumberKey AS accountNumberKey', 'user.name AS name', 'user.email AS email'])
    .addSelect('assignment.user_id IS NOT NULL', 'assigned')
    .orderBy('user.name', 'ASC').addOrderBy('user.id', 'ASC')
    .limit(pageSize + 1).offset((page - 1) * pageSize).getRawMany();
  return { items: items.slice(0, pageSize).map(({ accountNumberKey, assigned, ...user }) => ({
    ...user, accountNumber: accountNumberFor({ id: user.id, accountNumberKey }), assigned: Boolean(Number(assigned)),
  })), hasMore: items.length > pageSize };
}

export async function listUserDashboardRoles(userId) {
  const source = await getRoleSource();
  if (!await source.getRepository(User).existsBy({ id: userId, role: 'student', deletedAt: IsNull() })) return null;

  const assignedRoles = source.getRepository(DashboardRole).createQueryBuilder('role')
    .leftJoin(DashboardRoleAssignment, 'assignment', 'assignment.role_id = role.id AND assignment.user_id = :userId', { userId })
    .where('role.trashed_at IS NULL')
    .addSelect('assignment.user_id IS NOT NULL', 'assigned')
    .orderBy('role.name', 'ASC').getRawAndEntities();
  const [{ entities, raw }, supportAssigned] = await Promise.all([assignedRoles, isActiveSupportAgent(userId)]);
  return entities.map((role, index) => ({
    ...roleDetails(role), assigned: role.system_key === TAWK_SUPPORT_ROLE_KEY ? supportAssigned : Boolean(Number(raw[index].assigned)),
  }));
}

export async function updateUserDashboardRoles(userId, { addRoleIds, removeRoleIds, supportOptions }) {
  const source = await getRoleSource();
  await ensureSupportTables();
  return source.transaction(async (manager) => {
    const roleIds = [...addRoleIds, ...removeRoleIds];
    // FOR UPDATE works on both MySQL and MariaDB and serializes assignments with role deletion.
    const roles = await manager.getRepository(DashboardRole).find({
      select: { id: true, system_key: true }, where: { id: In(roleIds), trashed_at: IsNull() }, order: { id: 'ASC' }, lock: { mode: 'pessimistic_write' },
    });
    if (roles.length !== roleIds.length) return { missingRoles: true };
    const supportRoleId = roles.find(({ system_key }) => system_key === TAWK_SUPPORT_ROLE_KEY)?.id;
    const onlyRevokeSupport = roleIds.length === 1 && removeRoleIds.includes(supportRoleId);
    const user = await manager.getRepository(User).findOne({
      select: { id: true }, where: { id: userId, role: 'student', deletedAt: IsNull() }, lock: { mode: 'pessimistic_write' },
    });
    if (!user && !onlyRevokeSupport) return null;

    // The support roster stores this role's membership alongside targets and case history.
    const assignments = manager.getRepository(DashboardRoleAssignment);
    const current = await assignments.findBy({ user_id: userId, role_id: In(roleIds.filter((id) => id !== supportRoleId)) });
    const assigned = new Set(current.map(({ role_id }) => role_id));
    const addedRoleIds = addRoleIds.filter((id) => id !== supportRoleId && !assigned.has(id));
    const removedRoleIds = removeRoleIds.filter((id) => id !== supportRoleId && assigned.has(id));
    if (removedRoleIds.length) await assignments.delete({ user_id: userId, role_id: In(removedRoleIds) });
    if (addedRoleIds.length) await assignments.insert(addedRoleIds.map((roleId) => ({ user_id: userId, role_id: roleId })));
    if (supportRoleId) {
      const activate = addRoleIds.includes(supportRoleId);
      if (await setSupportAgentAssignment(manager, userId, activate, supportOptions)) {
        (activate ? addedRoleIds : removedRoleIds).push(supportRoleId);
      }
    }
    const isStaff = await assignments.existsBy({ user_id: userId }) ||
      await manager.getRepository(SupportAgent).existsBy({ userId, active: true });
    return { addedRoleIds, removedRoleIds, isStaff };
  });
}

export async function setDashboardRoleAssignment(roleId, userId, assigned, supportOptions) {
  const result = await updateUserDashboardRoles(userId, {
    addRoleIds: assigned ? [roleId] : [],
    removeRoleIds: assigned ? [] : [roleId],
    supportOptions,
  });
  return Boolean(result && !result.missingRoles);
}
