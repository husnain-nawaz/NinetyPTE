import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { registerCommerceRecycleRoutes } from '../../shared/registerCommerceRecycleRoutes.js';
import { requireDashboardPermission } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import {
  getDiscountDetails, listDiscountCodes, listDiscountRedemptions, recordDiscountRedemption, voidDiscountRedemption,
} from './discountRedemptions.model.js';
import { readPromotionDiscounts, saveAdminCoupon, validatePromoCoupon } from './discounts.model.js';

const discountsRouter = Router();
const manageDiscounts = requireDashboardPermission('discounts.manage');
const viewDiscounts = requireDashboardPermission('discounts');
const recordRedemptions = requireDashboardPermission('discounts.redeem');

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

discountsRouter.get('/admin/coupons', viewDiscounts, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listDiscountCodes(req.query));
}));

discountsRouter.get('/admin/coupons/:id', viewDiscounts, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid discount code ID.');
  const coupon = await getDiscountDetails(id);
  return coupon ? sendSuccess(res, coupon) : sendError(res, 'Discount code not found.', 404);
}));

discountsRouter.get('/admin/redemptions', viewDiscounts, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await listDiscountRedemptions(req.query, {
    includeUsers: hasDashboardPermission(req.user, 'users'),
    includeDeleted: req.user.role === 'superadmin',
  }));
}));

discountsRouter.post('/admin/coupons/:id/redemptions', recordRedemptions, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid discount code ID.');
  const recorded = await recordDiscountRedemption(id, req.user.id, req.body || {});
  writeAdminAuditLog({ adminUserId: req.user.id, action: 'record_discount_redemption',
    targetType: 'discount_redemption', targetKey: String(recorded.id), details: recorded, ipAddress: req.ip }).catch(() => {});
  return sendSuccess(res, recorded, 'Redemption recorded.', 201);
}));

discountsRouter.patch('/admin/redemptions/:id/void', recordRedemptions, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid redemption ID.');
  const record = await voidDiscountRedemption(id, req.user.id, req.body?.reason);
  writeAdminAuditLog({ adminUserId: req.user.id, action: 'void_discount_redemption',
    targetType: 'discount_redemption', targetKey: String(id), details: record, ipAddress: req.ip }).catch(() => {});
  return sendSuccess(res, { id }, 'Redemption voided.');
}));

discountsRouter.post(
  '/coupons/validate',
  asyncHandler(async (req, res) => {
    const code = String(req.body?.code || '').trim();
    if (!code) {
      return sendError(res, 'Promo code is required.', 400);
    }
    res.set('Cache-Control', 'no-store');
    const coupon = await validatePromoCoupon(code);
    if (!coupon) {
      return sendError(res, 'Invalid or expired promo code.', 404);
    }
    return sendSuccess(res, coupon, 'Valid promo code');
  })
);

export default discountsRouter;
