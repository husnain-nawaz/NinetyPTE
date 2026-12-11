import { Router } from 'express';
import { asyncHandler, sendSuccess } from '../../shared/apiResponse.js';
import { requireDashboardPermission, requireSuperAdmin } from '../auth/auth.middleware.js';
import { ensureLogTables, listRecentLogs } from './logs.model.js';

const logsRouter = Router();
const requireNotifications = requireDashboardPermission('notifications');

logsRouter.get(
  '/:logType',
  (req, res, next) => (req.params.logType === 'admin' ? requireNotifications : requireSuperAdmin)(req, res, next),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    await ensureLogTables();
    const rows = await listRecentLogs(req.params.logType);
    return sendSuccess(res, rows, `Loaded recent ${req.params.logType} logs`);
  })
);

export default logsRouter;
