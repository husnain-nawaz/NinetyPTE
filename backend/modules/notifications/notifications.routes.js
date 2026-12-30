import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { listRecruitmentNotifications, updateRecruitmentNotifications } from '../jobs/recruitment.model.js';
import { listVoucherNotifications, updateVoucherNotifications } from '../vouchers/voucherNotifications.model.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import {
  createContactMessage,
  ensureNotificationTables,
  listUserNotifications,
  markNotificationRead,
} from './notifications.model.js';

const notificationsRouter = Router();

notificationsRouter.get('/job-applications', requireStudentPortal, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listRecruitmentNotifications(req.user.id));
}));

notificationsRouter.patch('/job-applications', requireStudentPortal, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { action, id } = req.body || {};
  if (!['read', 'dismiss'].includes(action)) return sendError(res, 'Choose a valid notification action.');
  if (id !== undefined && (!Number.isInteger(id) || id < 1 || id > 4_294_967_295)) {
    return sendError(res, 'Choose a valid notification.');
  }
  await updateRecruitmentNotifications(req.user.id, action, id);
  return sendSuccess(res, { updated: true });
}));

notificationsRouter.get('/vouchers', requireStudentPortal, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listVoucherNotifications(req.user.id));
}));

notificationsRouter.patch('/vouchers', requireStudentPortal, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { action, id } = req.body || {};
  if (!['read', 'dismiss'].includes(action) || (id !== undefined && !readCommerceRecordId(id))) {
    return sendError(res, 'Choose a valid notification action.');
  }
  await updateVoucherNotifications(req.user.id, action, id === undefined ? undefined : Number(id));
  return sendSuccess(res, { updated: true });
}));

notificationsRouter.get(
  '/',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureNotificationTables();
    const list = await listUserNotifications(req.user.id);
    return sendSuccess(res, list, 'Loaded user notifications');
  })
);

notificationsRouter.patch(
  '/:id/read',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureNotificationTables();
    const out = await markNotificationRead(req.user.id, req.params.id);
    return sendSuccess(res, out, 'Marked notification as read');
  })
);

notificationsRouter.post(
  '/contact',
  asyncHandler(async (req, res) => {
    const { name, email, message } = req.body || {};
    if (!name || !email || !message) {
      return sendError(res, 'name, email, and message are required.', 400);
    }
    await ensureNotificationTables();
    const created = await createContactMessage(req.body);
    return sendSuccess(res, created, 'Submitted contact inquiry', 201);
  })
);

export default notificationsRouter;
