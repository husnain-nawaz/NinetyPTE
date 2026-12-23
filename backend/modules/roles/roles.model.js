import { In, IsNull, Not } from 'typeorm';
import { isDashboardPermission } from '../../shared/dashboardPermissions.js';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { User } from '../auth/user.entity.js';
import { DashboardRole, DashboardRoleAssignment } from './roles.entities.js';

let schemaReady;

export function ensureDashboardRoleTables() {
  schemaReady ??= ensureTables('auth', ['dashboard_roles', 'dashboard_role_assignments']).catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

async function getRoleSource() {
  await ensureDashboardRoleTables();
  return getDataSource('auth');
}

export async function withDashboardPermissions(user) {
  if (!user || user.role === 'superadmin') return user;
  const source = await getRoleSource();
  const roles = await source.getRepository(DashboardRole).createQueryBuilder('role')
    .innerJoin(DashboardRoleAssignment, 'assignment', 'assignment.role_id = role.id')
    .where('assignment.user_id = :userId', { userId: user.id })
    .andWhere('role.trashed_at IS NULL')
    .getMany();
  const dashboardPermissions = [...new Set(roles.flatMap(({ permissions }) => permissions).filter(isDashboardPermission))].sort();
  return { ...user, dashboardPermissions };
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
  return roles.map((role) => ({ ...role, permissions: role.permissions.filter(isDashboardPermission) }));
}

export async function saveDashboardRole(id, details) {
  const source = await getRoleSource();
  const roles = source.getRepository(DashboardRole);
  if (!id) {
    const result = await roles.insert(details);
    return { id: result.identifiers[0].id, ...details };
  }
  const result = await roles.update({ id, trashed_at: IsNull() }, details);
  return result.affected ? { id, ...details } : null;
}

export async function deleteDashboardRole(id) {
  const source = await getRoleSource();
  return source.transaction(async (manager) => {
    const result = await manager.getRepository(DashboardRole).update({ id, trashed_at: IsNull() }, { trashed_at: new Date() });
    if (!result.affected) return false;
    await manager.getRepository(DashboardRoleAssignment).delete({ role_id: id });
    return true;
  });
}

export async function listTrashedDashboardRoles() {
  const source = await getRoleSource();
  const roles = await source.getRepository(DashboardRole).find({
    select: { id: true, name: true, permissions: true, trashed_at: true }, where: { trashed_at: Not(IsNull()) }, order: { trashed_at: 'DESC' },
  });
  return roles.map(({ id, name, permissions, trashed_at }) => ({ id, name, permissions: permissions.filter(isDashboardPermission), deletedAt: trashed_at }));
}

export async function restoreDashboardRole(id) {
  const source = await getRoleSource();
  const result = await source.getRepository(DashboardRole).update({ id, trashed_at: Not(IsNull()) }, { trashed_at: null });
  return Boolean(result.affected);
}

export async function purgeDashboardRole(id) {
  const source = await getRoleSource();
  const result = await source.getRepository(DashboardRole).delete({ id, trashed_at: Not(IsNull()) });
  return Boolean(result.affected);
}

export async function listDashboardRoleUsers(roleId, { search, page }) {
  const source = await getRoleSource();
  if (!await source.getRepository(DashboardRole).existsBy({ id: roleId, trashed_at: IsNull() })) return null;

  const query = source.getRepository(User).createQueryBuilder('user')
    .leftJoin(DashboardRoleAssignment, 'assignment', 'assignment.user_id = user.id AND assignment.role_id = :roleId', { roleId })
    .where('user.role = :role AND user.deletedAt IS NULL', { role: 'student' });
  if (search) {
    query.andWhere("LOCATE(:search, CONCAT_WS(' ', user.name, user.email)) > 0", { search });
  } else {
    query.andWhere('assignment.user_id IS NOT NULL');
  }

  const pageSize = 20;
  const items = await query.select(['user.id AS id', 'user.name AS name', 'user.email AS email'])
    .addSelect('assignment.user_id IS NOT NULL', 'assigned')
    .orderBy('user.name', 'ASC').addOrderBy('user.id', 'ASC')
    .limit(pageSize + 1).offset((page - 1) * pageSize).getRawMany();
  return { items: items.slice(0, pageSize).map((user) => ({ ...user, assigned: Boolean(Number(user.assigned)) })), hasMore: items.length > pageSize };
}

export async function listUserDashboardRoles(userId) {
  const source = await getRoleSource();
  if (!await source.getRepository(User).existsBy({ id: userId, role: 'student', deletedAt: IsNull() })) return null;

  const roles = await source.getRepository(DashboardRole).createQueryBuilder('role')
    .leftJoin(DashboardRoleAssignment, 'assignment', 'assignment.role_id = role.id AND assignment.user_id = :userId', { userId })
    .where('role.trashed_at IS NULL')
    .select(['role.id AS id', 'role.name AS name'])
    .addSelect('assignment.user_id IS NOT NULL', 'assigned')
    .orderBy('role.name', 'ASC').getRawMany();
  return roles.map((role) => ({ ...role, assigned: Boolean(Number(role.assigned)) }));
}

export async function updateUserDashboardRoles(userId, { addRoleIds, removeRoleIds }) {
  const source = await getRoleSource();
  return source.transaction(async (manager) => {
    const roleIds = [...addRoleIds, ...removeRoleIds];
    // FOR UPDATE works on both MySQL and MariaDB and serializes assignments with role deletion.
    const roles = await manager.getRepository(DashboardRole).find({
      select: { id: true }, where: { id: In(roleIds), trashed_at: IsNull() }, order: { id: 'ASC' }, lock: { mode: 'pessimistic_write' },
    });
    if (roles.length !== roleIds.length) return { missingRoles: true };
    const user = await manager.getRepository(User).findOne({
      select: { id: true }, where: { id: userId, role: 'student', deletedAt: IsNull() }, lock: { mode: 'pessimistic_write' },
    });
    if (!user) return null;

    const assignments = manager.getRepository(DashboardRoleAssignment);
    const current = await assignments.findBy({ user_id: userId, role_id: In(roleIds) });
    const assigned = new Set(current.map(({ role_id }) => role_id));
    const addedRoleIds = addRoleIds.filter((id) => !assigned.has(id));
    const removedRoleIds = removeRoleIds.filter((id) => assigned.has(id));
    if (removedRoleIds.length) await assignments.delete({ user_id: userId, role_id: In(removedRoleIds) });
    if (addedRoleIds.length) await assignments.insert(addedRoleIds.map((roleId) => ({ user_id: userId, role_id: roleId })));
    const isStaff = await assignments.existsBy({ user_id: userId });
    return { addedRoleIds, removedRoleIds, isStaff };
  });
}

export async function setDashboardRoleAssignment(roleId, userId, assigned) {
  const result = await updateUserDashboardRoles(userId, {
    addRoleIds: assigned ? [roleId] : [],
    removeRoleIds: assigned ? [] : [roleId],
  });
  return Boolean(result && !result.missingRoles);
}
