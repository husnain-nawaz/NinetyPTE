import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { IsNull } from 'typeorm';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { registerCommerceRecycleRoutes } from '../../shared/registerCommerceRecycleRoutes.js';
import { isPortalHomePath, matchesPromoRoute } from '../../shared/promotionRoutes.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { resolveVisitorCountry } from '../ui-control/visitorCountry.js';
import {
  getDiscountDetails, listDiscountCodes, listDiscountRedemptions, recordDiscountRedemption, voidDiscountRedemption,
} from './discountRedemptions.model.js';
import { readPromotionDiscounts, saveAdminCoupon, setAdminCouponActive, validatePromoCoupon } from './discounts.model.js';
import { discountStatus } from './discountStatus.js';
import { readDiscountPromotions } from './discountPromotions.model.js';
import { readActivePromotionDiscounts, readEligiblePromotionDiscounts } from './promotionEligibility.model.js';
import { claimSystemDiscountOffer, dismissSystemDiscountOffer, readSystemDiscountOffer } from './systemDiscountOffers.model.js';

const discountsRouter = Router();
const manageDiscounts = requireDashboardPermission('discounts.manage');
const viewDiscounts = requireDashboardPermission('discounts');
const recordRedemptions = requireDashboardPermission('discounts.redeem');
const couponThrottle = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many discount checks. Please try again later.' },
};
const limitNetworkChecks = rateLimit({ ...couponThrottle, limit: 120, keyGenerator: (req) => ipKeyGenerator(req.ip || req.socket.remoteAddress) });
const limitAccountChecks = rateLimit({ ...couponThrottle, limit: 20, keyGenerator: (req) => String(req.user.id) });
const limitDashboardOffers = rateLimit({ ...couponThrottle, limit: 60, keyGenerator: (req) => String(req.user.id) });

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
    details: { audience: req.body?.audience, newUserDays: req.body?.newUserDays, selectedAccounts: req.body?.eligibleUserIds?.length },
    ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, coupon, 'Discount code saved.', creating ? 201 : 200);
});

discountsRouter.post('/admin/coupons', manageDiscounts, saveCoupon);
discountsRouter.patch('/admin/coupons/:id', manageDiscounts, saveCoupon);
discountsRouter.patch('/admin/coupons/:id/status', manageDiscounts, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid discount code ID.');
  const result = await setAdminCouponActive(id, req.body?.enabled);
  writeAdminAuditLog({ adminUserId: req.user.id,
    action: result.enabled ? 'activate_discount_code' : 'pause_discount_code',
    targetType: 'promo_coupons', targetKey: String(id), ipAddress: req.ip }).catch(() => {});
  return sendSuccess(res, result, result.enabled ? 'Discount activated.' : 'Discount paused.');
}));
registerCommerceRecycleRoutes(discountsRouter, {
  path: '/admin/coupons', dbKey: 'promo', table: 'promo_coupons', pauseOnTrash: { is_active: 0 }, eligibleRecords: { system_key: IsNull() },
});

discountsRouter.get(
  '/promotion-discounts',
  requireDashboardPermission('promotions'),
  asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const discounts = await readPromotionDiscounts();
    return sendSuccess(res, discounts.filter((discount) => discountStatus(discount) === 'Available')
      .map((discount) => discount.system_key ? { ...discount, code: null } : discount));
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
  limitNetworkChecks,
  requireStudentPortal,
  limitAccountChecks,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const { countryCode } = await resolveVisitorCountry(req);
    const coupon = await validatePromoCoupon(req.body?.code, req.user, { countryCode, promotionId: req.body?.promotionId });
    return sendSuccess(res, { code: coupon.code, discountType: coupon.discount_type, discountValue: coupon.discount_value,
      audience: coupon.audience, promotionId: coupon.promotion.id, promotionName: coupon.promotion.name }, 'Discount code is eligible.');
  })
);

discountsRouter.post('/coupons/offers/display', requireStudentPortal, limitAccountChecks, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { countryCode } = await resolveVisitorCountry(req);
  return sendSuccess(res, await claimSystemDiscountOffer(req.user, { countryCode }));
}));

discountsRouter.post('/coupons/offers/dashboard-home', requireStudentPortal, limitDashboardOffers, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const pathname = req.body?.pathname;
  if (!isPortalHomePath(pathname)) return sendError(res, 'Choose a valid student dashboard.', 400);

  const control = await readDiscountPromotions();
  if (!control?.isEnabled) return sendSuccess(res, { banners: [], reminder: null });
  const candidates = (control.config?.promotions ?? []).filter(promo =>
    promo.enabled && promo.placement === 'dashboard-banner' && promo.audience !== 'guests' && matchesPromoRoute(promo, pathname));
  const { countryCode } = await resolveVisitorCountry(req);
  const discounts = await readActivePromotionDiscounts(candidates);
  const terms = await readEligiblePromotionDiscounts(req.user, candidates, discounts, { countryCode });
  const byId = new Map(terms.map(({ id, discount }) => [id, discount]));
  const eligible = candidates.filter(({ id }) => byId.has(id));
  const regional = eligible.filter(({ countryScope }) => countryScope === 'specific');
  const banners = (regional.length ? regional : eligible).map(promo => ({ ...promo, discount: byId.get(promo.id) }));
  const reminder = banners.length ? null : await claimSystemDiscountOffer(req.user, { countryCode });
  return sendSuccess(res, { banners, reminder });
}));

discountsRouter.post('/coupons/offers/available', requireStudentPortal, limitAccountChecks, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { countryCode } = await resolveVisitorCountry(req);
  return sendSuccess(res, await claimSystemDiscountOffer(req.user, { reminder: false, countryCode }));
}));

discountsRouter.get('/coupons/offers/:id', requireStudentPortal, limitAccountChecks, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid offer ID.');
  const { countryCode } = await resolveVisitorCountry(req);
  const { summary } = await readSystemDiscountOffer(req.user, id, { countryCode, promotionId: req.query.promotion });
  return sendSuccess(res, summary);
}));

discountsRouter.post('/coupons/offers/:id/dismiss', requireStudentPortal, limitAccountChecks, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid offer ID.');
  await dismissSystemDiscountOffer(req.user, id);
  return sendSuccess(res, { id });
}));

export default discountsRouter;
