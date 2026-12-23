import { Router } from 'express';
import { readRecordPage } from '../../database/recordPages.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { requireDashboardPermission, requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import {
  ensurePromoTables,
  getOrCreateReferralProfile,
  readPromotionDiscounts,
  saveAdminCoupon,
  submitInstituteLead,
  validatePromoCoupon,
} from './promo.model.js';

const promoRouter = Router();

const saveCoupon = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const creating = req.method === 'POST';
  const id = creating ? null : readCommerceRecordId(req.params.id);
  if (!creating && !id) return sendError(res, 'Invalid discount code ID.');
  const coupon = await saveAdminCoupon(req.body, id);
  writeAdminAuditLog({
    adminUserId: req.user.id,
    action: creating ? 'create_discount_code' : 'update_discount_code',
    targetType: 'promo_coupons',
    targetKey: String(coupon.id),
    ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, coupon, 'Discount code saved.', creating ? 201 : 200);
});

promoRouter.post('/admin/coupons', requireSuperAdmin, saveCoupon);
promoRouter.patch('/admin/coupons/:id', requireSuperAdmin, saveCoupon);

promoRouter.get(
  '/promotion-discounts',
  requireDashboardPermission('promotions'),
  asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'private, no-store');
    return sendSuccess(res, await readPromotionDiscounts());
  })
);

promoRouter.get(
  '/admin/coupons',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const coupons = await readRecordPage('promo', 'promo_coupons', [
      'id', 'code', 'discount_type', 'discount_value', 'max_uses', 'used_count', 'expires_at', 'is_active',
    ], req.query);
    return sendSuccess(res, coupons);
  })
);

promoRouter.get(
  '/referrals/me',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    await ensurePromoTables();
    const profile = await getOrCreateReferralProfile(req.user.id);
    return sendSuccess(res, profile, 'Loaded referral profile');
  })
);

promoRouter.post(
  '/coupons/validate',
  asyncHandler(async (req, res) => {
    const code = String(req.body?.code || '').trim();
    if (!code) {
      return sendError(res, 'Promo code is required.', 400);
    }
    await ensurePromoTables();
    const coupon = await validatePromoCoupon(code);
    if (!coupon) {
      return sendError(res, 'Invalid or expired promo code.', 404);
    }
    return sendSuccess(res, coupon, 'Valid promo code');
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
