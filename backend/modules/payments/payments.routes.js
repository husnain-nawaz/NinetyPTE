import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { registerCommerceRecycleRoutes } from '../../shared/registerCommerceRecycleRoutes.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { ensureBillingTables } from '../billing/billing.model.js';
import { findAdminPayment, listAdminPayments } from './adminPayments.model.js';
import { createPaymentOrder } from './paymentOrders.model.js';

const paymentsRouter = Router();
const requirePayments = requireDashboardPermission('payments');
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

paymentsRouter.post(
  '/orders',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureBillingTables();
    const order = await createPaymentOrder(req.user.id, req.body || {});
    return sendSuccess(res, order, 'Created payment order record', 201);
  })
);

export default paymentsRouter;
