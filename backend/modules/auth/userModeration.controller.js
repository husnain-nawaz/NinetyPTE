import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { getUserModeration, updateUserModeration } from './userModeration.model.js';
import { parseDirectoryAccountId as parseId } from './auth.model.js';

const ACTIONS = new Set(['flag', 'clear_flag', 'set_restrictions', 'revoke_sessions', 'delete', 'restore']);
const PORTALS = new Set(['student', 'dashboard']);

function parseRestrictions(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const entries = Object.entries(input);
  if (!entries.length) return null;
  const restrictions = {};
  for (const [portal, access] of entries) {
    if (!PORTALS.has(portal) || typeof access?.restricted !== 'boolean') return null;
    const { restricted, until } = access;
    if (until != null && (typeof until !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(until))) return null;
    const date = until == null ? null : new Date(until);
    if (date && (!restricted || !Number.isFinite(date.getTime()) || date.toISOString() !== until)) return null;
    restrictions[portal] = { restricted, until: date };
  }
  return restrictions;
}

export const readUserModeration = asyncHandler(async (req, res) => {
  const id = parseId(req.params.userId);
  const beforeId = parseId(req.query.beforeId);
  if (!id || (req.query.beforeId !== undefined && !beforeId)) return sendError(res, 'Invalid account or history page.');
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await getUserModeration(id, beforeId));
});

export const changeUserModeration = asyncHandler(async (req, res) => {
  const id = parseId(req.params.userId);
  const { action, version, reason = '', restrictions } = req.body ?? {};
  if (!id || !ACTIONS.has(action) || !Number.isInteger(version) || version < 0 || version > 0xffffffff) {
    return sendError(res, 'Invalid account or moderation action.');
  }
  if (typeof reason !== 'string' || reason.trim().length > 500) return sendError(res, 'Use up to 500 characters for the reason.');
  if (['set_restrictions', 'revoke_sessions', 'delete', 'restore'].includes(action) && !reason.trim()) {
    return sendError(res, 'Enter a reason to record this change in account history.');
  }
  const access = action === 'set_restrictions' ? parseRestrictions(restrictions) : null;
  if (action === 'set_restrictions' && !access) return sendError(res, 'Choose valid portals and restriction end times.');
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await updateUserModeration(id, req.user, { action, version, reason: reason.trim() || null, restrictions: access }));
});
