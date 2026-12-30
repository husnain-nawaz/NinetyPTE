import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { registerCommerceRecycleRoutes } from '../../shared/registerCommerceRecycleRoutes.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { ensureBillingTables } from '../billing/billing.model.js';
import { findAdminPayment, listAdminPayments } from './adminPayments.model.js';
import { createPaymentOrder } from './paymentOrders.model.js';
import { confirmPaymentOrder } from './paymentConfirmation.model.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { resolveVisitorCountry } from '../ui-control/visitorCountry.js';

const paymentsRouter = Router();
const requirePayments = requireDashboardPermission('payments');
const limitOrders = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  message: { success: false, message: 'Too many checkout attempts. Please try again later.' },
});
registerCommerceRecycleRoutes(paymentsRouter, { path: '/admin/payments', dbKey: 'billing', table: 'payment_transactions' });

paymentsRouter.get('/admin/payments', requirePayments, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listAdminPayments(req.query));
}));

paymentsRouter.get('/admin/payments/:id', requirePayments, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid transaction ID.');
  const payment = await findAdminPayment(id);
  return payment ? sendSuccess(res, payment) : sendError(res, 'Transaction not found.', 404);
}));

paymentsRouter.post('/admin/payments/:id/confirm', requireDashboardPermission('payments.confirm'), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid transaction ID.');
  const result = await confirmPaymentOrder(id, req.user.id, req.body || {});
  if (!result.alreadyConfirmed) writeAdminAuditLog({ adminUserId: req.user.id, action: 'confirm_payment_order',
    targetType: 'payment_transactions', targetKey: String(id), ipAddress: req.ip,
    details: { subscriptionId: result.subscriptionId, rewardDays: result.rewardDays,
      voucherOrderId: result.voucherOrderId, mockVoucherCount: result.mockVoucherCount } }).catch(() => {});
  return sendSuccess(res, result, 'Payment confirmed');
}));

paymentsRouter.post(
  '/orders',
  requireStudentPortal,
  limitOrders,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    await ensureBillingTables();
    const { countryCode } = await resolveVisitorCountry(req);
    const order = await createPaymentOrder(req.user, req.body || {}, { countryCode });
    return sendSuccess(res, order, 'Created payment order record', 201);
  })
);

export default paymentsRouter;
