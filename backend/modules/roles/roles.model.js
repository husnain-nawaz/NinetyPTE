import { isDashboardPermission } from '../../../shared/dashboardPermissions.js';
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
  return source.getRepository(DashboardRole).find({ order: { name: 'ASC' } });
}

export async function saveDashboardRole(id, details) {
  const source = await getRoleSource();
  const roles = source.getRepository(DashboardRole);
  if (!id) {
    const result = await roles.insert(details);
    return { id: result.identifiers[0].id, ...details };
  }
  const result = await roles.update({ id }, details);
  return result.affected ? { id, ...details } : null;
}

export async function deleteDashboardRole(id) {
  const source = await getRoleSource();
  return Boolean((await source.getRepository(DashboardRole).delete({ id })).affected);
}

export async function listDashboardRoleUsers(roleId, { search, page }) {
  const source = await getRoleSource();
  if (!await source.getRepository(DashboardRole).existsBy({ id: roleId })) return null;

  const query = source.getRepository(User).createQueryBuilder('user')
    .leftJoin(DashboardRoleAssignment, 'assignment', 'assignment.user_id = user.id AND assignment.role_id = :roleId', { roleId })
    .where('user.role = :role', { role: 'student' });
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

export async function setDashboardRoleAssignment(roleId, userId, assigned) {
  const source = await getRoleSource();
  return source.transaction(async (manager) => {
    const role = await manager.getRepository(DashboardRole).findOne({ where: { id: roleId }, lock: { mode: 'pessimistic_read' } });
    if (!role) return false;
    const user = await manager.getRepository(User).findOne({ where: { id: userId, role: 'student' }, lock: { mode: 'pessimistic_write' } });
    if (!user) return false;

    const assignments = manager.getRepository(DashboardRoleAssignment);
    const key = { role_id: roleId, user_id: userId };
    if (!assigned) await assignments.delete(key);
    else if (!await assignments.existsBy(key)) await assignments.insert(key);
    return true;
  });
}
