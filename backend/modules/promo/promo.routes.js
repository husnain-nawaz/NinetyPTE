import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { parseDirectoryAccountId } from '../auth/auth.model.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import discountsRouter from '../discounts/discounts.routes.js';
import { ensurePromoTables, getOrCreateReferralProfile, listReferralProfiles, submitInstituteLead } from './promo.model.js';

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

promoRouter.get(
  '/referrals/admin',
  requireDashboardPermission('users.support'),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const beforeId = parseDirectoryAccountId(req.query.beforeId);
    if (req.query.beforeId !== undefined && !beforeId) return sendError(res, 'Invalid referral page.', 400);
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 32) : '';
    const userId = parseDirectoryAccountId(search.replace(/^#/, ''));
    const profiles = await readWithSchemaRecovery(() => listReferralProfiles({ beforeId, search, userId }),
      () => ensureTables('promo', ['referral_profiles']));
    return sendSuccess(res, profiles, 'Loaded referral profiles');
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
