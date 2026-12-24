import { Router } from 'express';
import { isCustomRolePermission } from '../../shared/dashboardPermissions.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { SUPPORT_LIMITS } from '../../shared/supportWorkspace.js';
import { requireSuperAdmin } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import {
  deleteDashboardRole, listDashboardRoles, listDashboardRoleUsers, listTrashedDashboardRoles, listUserDashboardRoles, purgeDashboardRole, restoreDashboardRole,
  saveDashboardRole, setDashboardRoleAssignment, updateUserDashboardRoles,
} from './roles.model.js';

const rolesRouter = Router();
rolesRouter.use(requireSuperAdmin, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

function parseId(value) {
  const id = Number(value);
  return /^\d+$/.test(value) && id > 0 && id <= 0xffffffff ? id : null;
}

function validRoleIds(ids) {
  return Array.isArray(ids) && ids.every((id) => typeof id === 'number' && parseId(id));
}

function auditRoleChange(req, roleId, action, details) {
  writeAdminAuditLog({ adminUserId: req.user.id, action, targetType: 'dashboard_roles', targetKey: String(roleId), details, ipAddress: req.ip }).catch(() => {});
}

function saveRole(isNew) {
  return asyncHandler(async (req, res) => {
    const id = isNew ? null : parseId(req.params.roleId);
    if (!isNew && !id) return sendError(res, 'Invalid role ID.');
    const { name, permissions } = req.body ?? {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (!trimmedName || trimmedName.length > 80) return sendError(res, 'Enter a role name of up to 80 characters.');
    if (/^(super[\s_-]*admin(istrator)?|website[\s_-]*(owner|admin(istrator)?)|tawk[\s_-]*support[\s_-]*agent|student)$/i.test(trimmedName)) {
      return sendError(res, 'Choose a different name. This role name is reserved.');
    }
    if (!Array.isArray(permissions) || !permissions.length || !permissions.every(isCustomRolePermission)) {
      return sendError(res, 'Select at least one valid dashboard permission.');
    }
    try {
      const role = await saveDashboardRole(id, { name: trimmedName, permissions: [...new Set(permissions)] });
      if (!role) return sendError(res, 'Role not found.', 404);
      auditRoleChange(req, role.id, isNew ? 'create_dashboard_role' : 'update_dashboard_role', { name: role.name, permissions: role.permissions });
      return sendSuccess(res, role, 'Role saved.', isNew ? 201 : 200);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return sendError(res, 'A role with this name already exists.', 409);
      throw error;
    }
  });
}

rolesRouter.get('/', asyncHandler(async (_req, res) => sendSuccess(res, await listDashboardRoles())));
rolesRouter.get('/recycle-bin', asyncHandler(async (_req, res) => sendSuccess(res, await listTrashedDashboardRoles())));
rolesRouter.delete('/recycle-bin/:roleId', asyncHandler(async (req, res) => {
  const roleId = parseId(req.params.roleId);
  if (!roleId) return sendError(res, 'Invalid role ID.');
  if (!await purgeDashboardRole(roleId)) return sendError(res, 'Role not found in the Recycle Bin.', 404);
  auditRoleChange(req, roleId, 'purge_dashboard_role', {});
  return sendSuccess(res, { id: roleId }, 'Role permanently deleted.');
}));
rolesRouter.post('/:roleId/restore', asyncHandler(async (req, res) => {
  const roleId = parseId(req.params.roleId);
  if (!roleId) return sendError(res, 'Invalid role ID.');
  if (!await restoreDashboardRole(roleId)) return sendError(res, 'Role not found in the Recycle Bin.', 404);
  auditRoleChange(req, roleId, 'restore_dashboard_role', {});
  return sendSuccess(res, { id: roleId }, 'Role restored.');
}));
rolesRouter.post('/', saveRole(true));
rolesRouter.put('/:roleId', saveRole(false));

rolesRouter.get('/users/:userId', asyncHandler(async (req, res) => {
  const userId = parseId(req.params.userId);
  if (!userId) return sendError(res, 'Invalid user ID.');
  const roles = await listUserDashboardRoles(userId);
  return roles ? sendSuccess(res, roles) : sendError(res, 'Eligible user not found.', 404);
}));

rolesRouter.patch('/users/:userId', asyncHandler(async (req, res) => {
  const userId = parseId(req.params.userId);
  if (!userId) return sendError(res, 'Invalid user ID.');
  const { addRoleIds, removeRoleIds } = req.body ?? {};
  if (!validRoleIds(addRoleIds) || !validRoleIds(removeRoleIds)) return sendError(res, 'Select valid dashboard roles.');
  const removing = new Set(removeRoleIds);
  if (addRoleIds.some((id) => removing.has(id))) return sendError(res, 'A role cannot be added and removed in the same request.');

  const changes = await updateUserDashboardRoles(userId, { addRoleIds: [...new Set(addRoleIds)], removeRoleIds: [...removing] });
  if (!changes) return sendError(res, 'Eligible user not found.', 404);
  if (changes.missingRoles) return sendError(res, 'A selected role no longer exists. Reload roles and try again.', 409);
  if (changes.addedRoleIds.length || changes.removedRoleIds.length) {
    writeAdminAuditLog({
      adminUserId: req.user.id,
      action: 'update_user_dashboard_roles',
      targetType: 'users',
      targetKey: String(userId),
      details: changes,
      ipAddress: req.ip,
    }).catch(() => {});
  }
  return sendSuccess(res, { userId, ...changes }, 'Dashboard roles updated.');
}));

rolesRouter.delete('/:roleId', asyncHandler(async (req, res) => {
  const roleId = parseId(req.params.roleId);
  if (!roleId) return sendError(res, 'Invalid role ID.');
  if (!await deleteDashboardRole(roleId)) return sendError(res, 'Role not found.', 404);
  auditRoleChange(req, roleId, 'delete_dashboard_role', {});
  return sendSuccess(res, { id: roleId }, 'Role moved to the Recycle Bin.');
}));

rolesRouter.get('/:roleId/users', asyncHandler(async (req, res) => {
  const roleId = parseId(req.params.roleId);
  const page = parseId(req.query.page ?? '1');
  if (!roleId || !page) return sendError(res, 'Invalid role or results page.');
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 190) : '';
  const result = await listDashboardRoleUsers(roleId, { search, page });
  return result ? sendSuccess(res, result) : sendError(res, 'Role not found.', 404);
}));

function changeAssignment(assigned) {
  return asyncHandler(async (req, res) => {
    const roleId = parseId(req.params.roleId);
    const userId = parseId(req.params.userId);
    if (!roleId || !userId) return sendError(res, 'Invalid role or user ID.');
    const { dailyTarget, version } = req.body ?? {};
    if (dailyTarget !== undefined && (!assigned || !Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > SUPPORT_LIMITS.target)) {
      return sendError(res, 'Enter a valid daily chat target.');
    }
    if (version !== undefined && (!Number.isInteger(version) || version < 0 || version > 0xffffffff)) {
      return sendError(res, 'Reload the support agent before changing access.');
    }
    if (!await setDashboardRoleAssignment(roleId, userId, assigned, { dailyTarget, version })) {
      return sendError(res, 'Role or eligible user not found.', 404);
    }
    auditRoleChange(req, roleId, assigned ? 'assign_dashboard_role' : 'revoke_dashboard_role', { userId, dailyTarget });
    return sendSuccess(res, { userId, assigned });
  });
}

rolesRouter.put('/:roleId/users/:userId', changeAssignment(true));
rolesRouter.delete('/:roleId/users/:userId', changeAssignment(false));

export default rolesRouter;
