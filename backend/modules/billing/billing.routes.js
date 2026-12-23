import { Router } from 'express';
import { readRecordPage } from '../../database/recordPages.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { findAdminPayment, listAdminPayments } from './adminPayments.model.js';
import {
  createPaymentOrder,
  ensureBillingTables,
  getUserActiveSubscription,
  listSubscriptionPlans,
  saveExamVoucherOrder,
} from './billing.model.js';

const billingRouter = Router();

const saveVoucher = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const creating = req.method === 'POST';
  const id = creating ? null : readCommerceRecordId(req.params.id);
  if (!creating && !id) return sendError(res, 'Invalid voucher order ID.');
  const order = await saveExamVoucherOrder(req.body, id);
  writeAdminAuditLog({
    adminUserId: req.user.id,
    action: creating ? 'create_exam_voucher_order' : 'update_exam_voucher_order',
    targetType: 'exam_voucher_orders',
    targetKey: String(order.id),
    details: { status: order.status },
    ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, order, 'Voucher order saved.', creating ? 201 : 200);
});

billingRouter.post('/admin/voucher-orders', requireSuperAdmin, saveVoucher);
billingRouter.patch('/admin/voucher-orders/:id', requireSuperAdmin, saveVoucher);

billingRouter.get('/admin/payments', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listAdminPayments(req.query));
}));

billingRouter.get('/admin/payments/:id', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid transaction ID.');
  const payment = await findAdminPayment(id);
  return payment ? sendSuccess(res, payment) : sendError(res, 'Transaction not found.', 404);
}));

billingRouter.get(
  '/admin/voucher-orders',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const orders = await readRecordPage('billing', 'exam_voucher_orders', [
      'id', 'user_id', 'exam_type', 'country_code', 'discount_pkr', 'status', 'created_at',
    ], req.query);
    return sendSuccess(res, orders);
  })
);

billingRouter.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    await ensureBillingTables();
    const plans = await listSubscriptionPlans();
    return sendSuccess(res, plans, 'Loaded subscription plans');
  })
);

billingRouter.get(
  '/subscription',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureBillingTables();
    const subscription = await getUserActiveSubscription(req.user.id);
    return sendSuccess(res, { subscription }, 'Loaded user subscription status');
  })
);

billingRouter.post(
  '/orders',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensureBillingTables();
    const order = await createPaymentOrder(req.user.id, req.body || {});
    return sendSuccess(res, order, 'Created payment order record', 201);
  })
);

export default billingRouter;
