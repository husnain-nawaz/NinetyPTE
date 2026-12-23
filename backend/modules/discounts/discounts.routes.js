import { Router } from 'express';
import { readRecordPage } from '../../database/recordPages.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { registerCommerceRecycleRoutes } from '../../shared/registerCommerceRecycleRoutes.js';
import { requireDashboardPermission } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { ensurePromoTables } from '../promo/promo.model.js';
import { readPromotionDiscounts, saveAdminCoupon, validatePromoCoupon } from './discounts.model.js';

const discountsRouter = Router();
const manageDiscounts = requireDashboardPermission('discounts.manage');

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

discountsRouter.post('/admin/coupons', manageDiscounts, saveCoupon);
discountsRouter.patch('/admin/coupons/:id', manageDiscounts, saveCoupon);
registerCommerceRecycleRoutes(discountsRouter, {
  path: '/admin/coupons', dbKey: 'promo', table: 'promo_coupons', pauseOnTrash: { is_active: 0 },
});

discountsRouter.get(
  '/promotion-discounts',
  requireDashboardPermission('promotions'),
  asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'private, no-store');
    return sendSuccess(res, await readPromotionDiscounts());
  })
);

discountsRouter.get(
  '/admin/coupons',
  requireDashboardPermission('discounts'),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const coupons = await readRecordPage('promo', 'promo_coupons', [
      'id', 'code', 'discount_type', 'discount_value', 'max_uses', 'used_count', 'expires_at', 'is_active',
    ], req.query);
    return sendSuccess(res, coupons);
  })
);

discountsRouter.post(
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

export default discountsRouter;
