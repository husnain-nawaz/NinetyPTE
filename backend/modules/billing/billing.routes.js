import { Router } from 'express';
import { asyncHandler, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { findDirectoryAccount } from '../auth/auth.model.js';
import { readWithSchemaRecovery } from '../../database/schema.js';
import paymentsRouter from '../payments/payments.routes.js';
import vouchersRouter from '../vouchers/vouchers.routes.js';
import { ensureBillingTables, getUserActiveSubscription, listSubscriptionPlans } from './billing.model.js';

const billingRouter = Router();

billingRouter.use(vouchersRouter);
billingRouter.use(paymentsRouter);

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
    res.set('Cache-Control', 'private, no-store');
    const staffAccess = req.user.role === 'superadmin' || Boolean((await findDirectoryAccount(req.user.id, false))?.isStaff);
    if (staffAccess) return sendSuccess(res, { staffAccess, subscription: null }, 'Loaded staff access');
    const subscription = await readWithSchemaRecovery(() => getUserActiveSubscription(req.user.id), ensureBillingTables);
    return sendSuccess(res, { staffAccess, subscription }, 'Loaded user subscription status');
  })
);

export default billingRouter;
