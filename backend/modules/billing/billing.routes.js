import { Router } from 'express';
import { readRecordPage } from '../../database/recordPages.js';
import { asyncHandler, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  createPaymentOrder,
  ensureBillingTables,
  getUserActiveSubscription,
  listSubscriptionPlans,
} from './billing.model.js';

const billingRouter = Router();

billingRouter.get(
  '/admin/voucher-orders',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const orders = await readRecordPage('billing', 'exam_voucher_orders', [
      'id', 'user_id', 'exam_type', 'country_code', 'status', 'created_at',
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
