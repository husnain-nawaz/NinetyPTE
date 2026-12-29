import { randomUUID } from 'node:crypto';
import { DASHBOARD_CONTENT_KEY, dashboardVideoSource } from '../../shared/dashboardContent.js';
import { ACTIVE_SIDEBAR_BANNER_LIMIT, SIDEBAR_BANNER_LIBRARY_LIMIT, SIDEBAR_BANNER_TRACKS, SIDEBAR_BANNERS_KEY, sidebarBannerDestination, sidebarBannerMediaUrl } from '../../shared/sidebarBanners.js';
import { matchesPromotionSchedule } from '../../shared/promotionSchedule.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readPromotionDiscounts, validatePromoCoupon } from '../discounts/discounts.model.js';
import { readDiscountPromotions } from '../discounts/discountPromotions.model.js';
import { discountStatus } from '../discounts/discountStatus.js';
import { claimSystemDiscountOffer } from '../discounts/systemDiscountOffers.model.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { isGradingMediaKey, libraryAssetKey } from '../media/managedMediaReference.js';
import { findUiControlByKey, saveSidebarBanners } from './uiControl.model.js';
import { resolveVisitorCountry } from './visitorCountry.js';

const emptyLineup = { banners: [], revision: 0 };
const isStudentMedia = (url) => !isGradingMediaKey(libraryAssetKey(url));

async function readVideoSources() {
  const control = await findUiControlByKey(DASHBOARD_CONTENT_KEY);
  return (control?.config.videos ?? []).filter(({ published, url, thumbnailUrl }) =>
    published && dashboardVideoSource(url) && isStudentMedia(url) && isStudentMedia(thumbnailUrl));
}

async function readSidebarPromotionSources() {
  const control = await readDiscountPromotions();
  const campaigns = (control?.config.promotions ?? []).filter(({ placement, audience }) => placement !== 'top-bar' && audience !== 'guests');
  const ids = [...new Set(campaigns.map(({ discountId }) => discountId).filter(Boolean))];
  const records = await readPromotionDiscounts(ids);
  const discounts = new Map(records.filter((discount) => discountStatus(discount) === 'Available').map((discount) => [discount.id, discount]));
  return { enabled: control?.isEnabled, campaigns, discounts };
}

function sidebarDiscount(coupon, { includeCode = false, offerId = null } = {}) {
  return {
    code: includeCode ? coupon.code : null,
    systemKey: coupon.system_key,
    discountType: coupon.discount_type,
    discountValue: coupon.discount_value,
    expiresAt: coupon.expires_at,
    offerId,
  };
}

async function readEligibleSidebarPromotions(req, managedIds, selectedIds) {
  const { enabled, campaigns, discounts } = await readSidebarPromotionSources();
  if (!enabled || !discounts.size) return [];
  const { countryCode } = await resolveVisitorCountry(req);
  const now = new Date();
  const eligible = campaigns.filter((promotion) => promotion.enabled && discounts.has(promotion.discountId) &&
    (selectedIds.has(promotion.id) || (promotion.placement === 'right-rail-card' && !managedIds.has(promotion.id))) &&
    (promotion.countryScope !== 'specific' || promotion.targetCountries?.includes(countryCode)) &&
    matchesPromotionSchedule(promotion, now));
  return (await Promise.all(eligible.map(async (promotion) => {
    const coupon = discounts.get(promotion.discountId);
    const selection = { countryCode, promotionId: promotion.id };
    try {
      if (coupon.system_key) {
        const offer = await claimSystemDiscountOffer(req.user, { ...selection, reminder: false });
        return offer && { ...promotion, discount: sidebarDiscount(coupon, { offerId: offer.offerId }) };
      }
      const discount = await validatePromoCoupon(coupon.code, req.user, selection);
      return { ...promotion, discount: sidebarDiscount(discount, { includeCode: true }) };
    } catch (error) {
      if (error.statusCode >= 400 && error.statusCode < 500) return null;
      throw error;
    }
  }))).filter(Boolean);
}

export const readActiveSidebarBanners = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const track = req.query.track ?? 'academic';
  if (track !== 'academic' && track !== 'core') return sendError(res, 'Choose a valid exam track.', 400);

  const control = await findUiControlByKey(SIDEBAR_BANNERS_KEY);
  const stored = control?.config.banners ?? [];
  const candidates = stored.filter((entry) => entry.active && (!entry.track || entry.track === 'both' || entry.track === track));
  const managedIds = new Set(stored.filter(({ type, sourceId }) => type === 'promotion' && sourceId).map(({ sourceId }) => sourceId));
  const selectedIds = new Set(candidates.filter(({ type }) => type === 'promotion').map(({ sourceId }) => sourceId));
  const [sources, campaigns] = await Promise.all([
    candidates.some((entry) => entry.type === 'video' && entry.sourceId) ? readVideoSources() : [],
    readEligibleSidebarPromotions(req, managedIds, selectedIds).catch(() => []),
  ]);
  const videos = new Map(sources.map((video) => [video.id, video]));
  const promotions = new Map(campaigns.map((promotion) => [promotion.id, promotion]));
  const banners = candidates.flatMap((entry) => {
    if (entry.type === 'promotion') {
      const promotion = promotions.get(entry.sourceId);
      return promotion ? [{ ...entry, promotion }] : [];
    }
    if (entry.type !== 'video' || !entry.sourceId) return [entry];
    const video = videos.get(entry.sourceId);
    if (!video || (video.track !== track && video.track !== 'both')) return [];
    return [{ ...entry, url: video.url, thumbnailUrl: entry.thumbnailUrl || video.thumbnailUrl || '' }];
  });
  return sendSuccess(res, {
    banners: banners.slice(0, ACTIVE_SIDEBAR_BANNER_LIMIT),
    rightRailPromotions: campaigns.filter(({ id }) => !managedIds.has(id)),
  });
});

export const readSidebarBannersEditor = asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const [control, videos, { enabled, campaigns, discounts }] = await Promise.all([
    findUiControlByKey(SIDEBAR_BANNERS_KEY), readVideoSources(), readSidebarPromotionSources(),
  ]);
  const promotions = campaigns.map((promotion) => {
    const coupon = discounts.get(promotion.discountId);
    return { ...promotion, enabled: Boolean(enabled && promotion.enabled),
      discount: coupon ? sidebarDiscount(coupon, { includeCode: !coupon.system_key && coupon.audience !== 'selected_users' }) : null };
  });
  return sendSuccess(res, { ...(control?.config ?? emptyLineup), videos, promotions });
});

export const updateSidebarBanners = asyncHandler(async (req, res) => {
  const { banners, revision } = req.body || {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !Array.isArray(banners) || banners.length > SIDEBAR_BANNER_LIBRARY_LIMIT) {
    return sendError(res, `Reload the editor. The library supports up to ${SIDEBAR_BANNER_LIBRARY_LIMIT} banners.`, 400);
  }
  const activeCount = banners.filter((banner) => banner?.active === true).length;
  if (activeCount > ACTIVE_SIDEBAR_BANNER_LIMIT) {
    return sendError(res, `Deactivate a banner before activating another. Up to ${ACTIVE_SIDEBAR_BANNER_LIMIT} banners can be active.`, 400);
  }

  const cleanBanners = [];
  const ids = new Set();
  for (const item of banners) {
    const title = typeof item?.title === 'string' ? item.title.trim().slice(0, 150) : '';
    const type = item?.type;
    const track = item?.track ?? 'both';
    const sourceId = typeof item?.sourceId === 'string' ? item.sourceId.trim() : '';
    if (!title || !['image', 'video', 'promotion'].includes(type) || typeof item.active !== 'boolean' ||
      !SIDEBAR_BANNER_TRACKS.includes(track) || sourceId.length > 64 || (type === 'promotion' && !sourceId)) {
      return sendError(res, 'Choose a banner type, title, exam track, and campaign for promotion banners.', 400);
    }
    const linkedVideo = type === 'video' && sourceId;
    const url = linkedVideo ? '' : sidebarBannerMediaUrl(type, item.url);
    const thumbnailUrl = type === 'video' ? sidebarBannerMediaUrl('image', item.thumbnailUrl) : '';
    const destination = type === 'video' ? '' : sidebarBannerDestination(item.destination);
    if ((!linkedVideo && item.url && !url) || (type === 'video' && item.thumbnailUrl && !thumbnailUrl) ||
      (type !== 'video' && item.destination && !destination) || (type === 'video' && !linkedVideo && !url) ||
      (type === 'image' && !url && !destination)) {
      return sendError(res, 'Use a playable video link, or add an image or destination to the custom banner.', 400);
    }
    if (![url, thumbnailUrl].every(isStudentMedia)) return sendError(res, 'Choose media that is available to students.', 400);

    const id = typeof item.id === 'string' && /^[a-f\d-]{36}$/i.test(item.id) ? item.id.toLowerCase() : randomUUID();
    if (ids.has(id)) return sendError(res, 'Each banner must have a unique ID.', 400);
    ids.add(id);
    cleanBanners.push({ id, title, type, track, sourceId: type === 'image' ? '' : sourceId, url, thumbnailUrl, destination, active: item.active });
  }

  const linked = cleanBanners.filter(({ sourceId }) => sourceId);
  if (linked.length) {
    const [previous, promotionSources, videos] = await Promise.all([
      findUiControlByKey(SIDEBAR_BANNERS_KEY),
      linked.some(({ type }) => type === 'promotion') ? readSidebarPromotionSources() : null,
      linked.some(({ type }) => type === 'video') ? readVideoSources() : [],
    ]);
    const previousById = new Map((previous?.config.banners ?? []).map((entry) => [entry.id, entry]));
    const promotions = new Map(promotionSources?.campaigns.map((promotion) => [promotion.id, promotion]) ?? []);
    const videoIds = new Set(videos.map(({ id }) => id));
    for (const { id, type, sourceId, active } of linked) {
      const saved = previousById.get(id);
      if (type === 'promotion') {
        const campaign = promotions.get(sourceId);
        if (campaign && promotionSources.discounts.has(campaign.discountId) && (!active || (promotionSources.enabled && campaign.enabled))) continue;
        if (saved?.type === type && saved.sourceId === sourceId && (!active || saved.active)) continue;
        return sendError(res, 'Choose a promotion with an active linked discount before showing this banner.', 409);
      }
      if (videoIds.has(sourceId) || (saved?.type === type && saved.sourceId === sourceId && (!active || saved.active))) continue;
      return sendError(res, 'The linked source is unavailable. Choose another campaign or published video.', 409);
    }
  }

  const saved = await saveSidebarBanners({ banners: cleanBanners, revision });
  writeAdminAuditLog({ adminUserId: req.user.id, action: 'update_sidebar_banners', targetType: 'ui_controls',
    targetKey: SIDEBAR_BANNERS_KEY, details: { bannerCount: cleanBanners.length, activeCount }, ipAddress: req.ip }).catch(() => {});
  return sendSuccess(res, saved);
});
