import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireStudentPortal } from '../auth/auth.middleware.js';
import { readWithSchemaRecovery } from '../../database/schema.js';
import discountsRouter from '../discounts/discounts.routes.js';
import { ensurePromoTables, getOrCreateReferralProfile, submitInstituteLead } from './promo.model.js';

const promoRouter = Router();

promoRouter.use(discountsRouter);

promoRouter.get(
  '/referrals/me',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const profile = await readWithSchemaRecovery(() => getOrCreateReferralProfile(req.user.id), ensurePromoTables);
    return sendSuccess(res, profile, 'Loaded referral profile');
  })
);

promoRouter.post(
  '/institute-leads',
  asyncHandler(async (req, res) => {
    const { instituteName, contactName, email } = req.body || {};
    if (!instituteName || !contactName || !email) {
      return sendError(res, 'instituteName, contactName, and email are required.', 400);
    }
    await ensurePromoTables();
    const lead = await submitInstituteLead(req.body);
    return sendSuccess(res, lead, 'Submitted B2B institute inquiry', 201);
  })
);

export default promoRouter;
