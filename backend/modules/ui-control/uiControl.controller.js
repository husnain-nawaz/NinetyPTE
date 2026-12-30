import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { normalizeAnnouncementBarStyle } from '../../shared/announcementBarStyles.js';
import { announcementMessageFields, ANNOUNCEMENT_MESSAGE_LIMIT } from '../../shared/announcementMessage.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { SITE_FAVICON_CONTROL } from '../../shared/siteFavicon.js';
import { DASHBOARD_CONTENT_KEY } from '../../shared/dashboardContent.js';
import { SIDEBAR_BANNERS_KEY } from '../../shared/sidebarBanners.js';
import { SITE_SEARCH_VISIBILITY_CONTROL } from '../../shared/siteSearchVisibility.js';
import { DEFAULT_THEME } from '../../shared/siteThemeDefaults.js';
import { getTawkChatUrl, SITE_SUPPORT_CONTROL } from '../../shared/siteSupport.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { discountStatus } from '../discounts/discountStatus.js';
import { readPromotionDiscounts } from '../discounts/discounts.model.js';
import { readDiscountPromotions } from '../discounts/discountPromotions.model.js';
import { readActivePromotionDiscounts, readEligiblePromotionDiscounts } from '../discounts/promotionEligibility.model.js';
import {
  findUiControlByKey,
  readSiteTheme,
  listUiControls,
  listUiRecycleItems,
  purgeUiRecycleItem,
  readSupportConnection,
  restoreUiRecycleItem,
  saveRecyclableUiControl,
  saveSupportConnection,
  upsertUiControl,
} from './uiControl.model.js';
import { readFaviconPng } from './siteFavicon.js';
import { invalidateSiteSearchVisibility } from './siteSearchVisibility.js';
import { isRecyclableCollection } from './uiControlRecycleBin.js';
import { resolveVisitorCountry } from './visitorCountry.js';

/**
 * GET /api/ui-control/visitor-geo — resolves the request's approximate network country.
 */
export const getVisitorGeoInfo = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await resolveVisitorCountry(req), 'Resolved visitor geo metadata');
});

export const getAccountPromotionDiscounts = asyncHandler(async (req, res) => {
  const control = await readDiscountPromotions();
  if (!control?.isEnabled) return sendSuccess(res, []);
  const ids = Array.isArray(req.query.id) ? req.query.id : [req.query.id];
  const wanted = new Set(ids.filter((id) => typeof id === 'string' && id.length <= 64).slice(0, 40));
  const campaigns = (control.config?.promotions ?? []).filter(({ id, enabled }) => enabled && wanted.has(id));
  const active = await readActivePromotionDiscounts(campaigns);
  const privateDiscounts = new Map([...active].filter(([, coupon]) => coupon.system_key || coupon.audience === 'selected_users'));
  if (!privateDiscounts.size) return sendSuccess(res, []);
  const { countryCode } = await resolveVisitorCountry(req);
  return sendSuccess(res, await readEligiblePromotionDiscounts(req.user, campaigns, privateDiscounts, { countryCode }));
});

/**
 * GET /api/ui-control — returns all UI control records from MySQL.
 */
export const getAllUiControls = asyncHandler(async (_req, res) => {
  const controls = await listUiControls();
  const privateKeys = [SITE_SUPPORT_CONTROL, DASHBOARD_CONTENT_KEY, SIDEBAR_BANNERS_KEY];
  const decorated = await Promise.all(controls.filter(({ controlKey }) => !privateKeys.includes(controlKey)).map((control) =>
    control.controlKey === 'site_promotions' ? promotionResponse(control) : control
  ));
  return sendSuccess(res, decorated, 'Loaded UI controls from database');
});

/**
 * GET /api/ui-control/:controlKey — returns one UI control entry by key.
 */
export const getUiControlByKey = asyncHandler(async (req, res) => {
  if (req.params.controlKey.toLowerCase() === SITE_SUPPORT_CONTROL) {
    const { chatUrl, isEnabled } = await readSupportConnection();
    return sendSuccess(res, { controlKey: SITE_SUPPORT_CONTROL, isEnabled, config: { chatUrl: isEnabled ? chatUrl : '' } });
  }
  const control = await (req.params.controlKey === 'site_theme' ? readSiteTheme() : findUiControlByKey(req.params.controlKey));
  if (!control) {
    if (req.params.controlKey === SITE_FAVICON_CONTROL) {
      return sendSuccess(res, { controlKey: SITE_FAVICON_CONTROL, isEnabled: false, config: { image: '' } });
    }
    if (req.params.controlKey === SITE_SEARCH_VISIBILITY_CONTROL) {
      return sendSuccess(res, { controlKey: SITE_SEARCH_VISIBILITY_CONTROL, isEnabled: false, config: {} });
    }
    return sendError(res, `UI control "${req.params.controlKey}" not found`, 404);
  }
  if (control.controlKey === 'site_promotions' && req.query.visitorGeo === '1') {
    res.set('Cache-Control', 'private, no-store');
    const [promotionControl, visitorGeo] = await Promise.all([promotionResponse(control), resolveVisitorCountry(req)]);
    return sendSuccess(res, { ...promotionControl, visitorGeo }, 'Loaded UI control record');
  }
  const response = control.controlKey === 'site_promotions' ? await promotionResponse(control) : control;
  return sendSuccess(res, response, 'Loaded UI control record');
});

const HEX_RE = /^#[0-9a-f]{6}$/i;
const VALID_APPEARANCE_MODES = new Set(['user-light', 'user-dark', 'force-dark', 'force-light']);

function sanitizeThemeTokens(tokens = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(tokens || {})) {
    if (typeof value === 'string' && HEX_RE.test(value.trim())) {
      clean[key] = value.trim().toLowerCase();
    }
  }
  return clean;
}

function sanitizeSiteThemePayload(config = {}) {
  const customThemes = Array.isArray(config.customThemes)
    ? config.customThemes
        .filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string')
        .slice(0, 24)
        .map((item) => ({
          id: String(item.id).trim().slice(0, 64),
          name: String(item.name).trim().slice(0, 60) || 'Custom Theme',
          description: String(item.description || '').trim().slice(0, 140),
          tokens: sanitizeThemeTokens(item.tokens),
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
        }))
    : [];

  return {
    activeThemeId: typeof config.activeThemeId === 'string' && config.activeThemeId.trim()
      ? config.activeThemeId.trim().slice(0, 64)
      : DEFAULT_THEME.id,
    appearanceMode: VALID_APPEARANCE_MODES.has(config.appearanceMode) ? config.appearanceMode : 'user-light',
    modeRevision: Number.isFinite(Number(config.modeRevision)) && Number(config.modeRevision) > 0
      ? Math.floor(Number(config.modeRevision))
      : 1,
    activeTokens: sanitizeThemeTokens(config.activeTokens),
    customThemes,
    updatedAt: new Date().toISOString(),
  };
}

const VALID_PROMO_PLACEMENTS = new Set(['dashboard-banner', 'right-rail-card', 'popup-modal', 'floating-card', 'top-bar']);
const VALID_TARGET_SCOPES = new Set(['all', 'dashboard', 'landing', 'practice', 'custom']);
const VALID_COUNTRY_SCOPES = new Set(['all', 'specific']);
const VALID_PROMO_CATEGORIES = new Set(['limited-offer', 'festival', 'friday-sale', 'new-joining', 'announcement', 'custom']);
const VALID_AUDIENCES = new Set(['all', 'logged-in', 'guests']);
const VALID_IMAGE_MODES = new Set(['none', 'gift-art', 'side-image', 'top-cover', 'full-banner-image']);
const VALID_FREQUENCIES = new Set(['always-per-load', 'once-per-session', 'once-until-updated']);
const COUNTRY_CODE_RE = /^[A-Z]{2}$/;

function sanitizePromoUrl(value, allowEmpty = true) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, 500);
  if (!trimmed) return allowEmpty ? '' : '/';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
  } catch {
    return '';
  }
  return '';
}

function sanitizePromotionsPayload(config = {}) {
  const list = Array.isArray(config.promotions) ? config.promotions : [];
  const promotions = list
    .filter((item) => item && typeof item === 'object')
    .slice(0, 40)
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `promo-${idx + 1}`,
      name: String(item.name || 'Promotional Offer').trim().slice(0, 80),
      campaignCategory: VALID_PROMO_CATEGORIES.has(item.campaignCategory) ? item.campaignCategory : 'limited-offer',
      festivalName: String(item.festivalName || '').trim().slice(0, 50),
      enabled: Boolean(item.enabled),
      discountId: readCommerceRecordId(item.discountId),
      placement: VALID_PROMO_PLACEMENTS.has(item.placement) ? item.placement : 'dashboard-banner',
      ...(item.placement === 'top-bar' && {
        announcementStyle: normalizeAnnouncementBarStyle(item.announcementStyle),
      }),
      countryScope: VALID_COUNTRY_SCOPES.has(item.countryScope) ? item.countryScope : 'all',
      targetCountries: Array.isArray(item.targetCountries)
        ? [...new Set(item.targetCountries.map((c) => String(c || '').trim().toUpperCase()).filter((c) => COUNTRY_CODE_RE.test(c)))].slice(0, 40)
        : [],
      scheduleDays: Array.isArray(item.scheduleDays)
        ? [...new Set(item.scheduleDays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
        : [],
      startsAt: typeof item.startsAt === 'string' ? item.startsAt.trim().slice(0, 40) : '',
      endsAt: typeof item.endsAt === 'string' ? item.endsAt.trim().slice(0, 40) : '',
      targetScope: VALID_TARGET_SCOPES.has(item.targetScope) ? item.targetScope : 'dashboard',
      targetPaths: Array.isArray(item.targetPaths)
        ? item.targetPaths.map((p) => String(p || '').trim().slice(0, 120)).filter((p) => p.startsWith('/')).slice(0, 20)
        : [],
      audience: VALID_AUDIENCES.has(item.audience) ? item.audience : 'all',
      eyebrow: String(item.eyebrow || '').trim().slice(0, 90),
      headlinePrefix: String(item.headlinePrefix || '').trim().slice(0, 50),
      headlineHighlight: String(item.headlineHighlight || '').trim().slice(0, 60),
      headlineSuffix: String(item.headlineSuffix || '').trim().slice(0, 60),
      description: String(item.description || '').trim().slice(0, 260),
      features: Array.isArray(item.features)
        ? item.features.map((f) => String(f || '').trim().slice(0, 40)).filter(Boolean).slice(0, 6)
        : [],
      ctaLabel: String(item.ctaLabel || '').trim().slice(0, 40),
      ctaUrl: sanitizePromoUrl(item.ctaUrl, true),
      showCountdown: Boolean(item.showCountdown),
      countdownLabel: String(item.countdownLabel || 'OFFER ENDS IN').trim().slice(0, 40),
      countdownEndsAt: typeof item.countdownEndsAt === 'string' ? item.countdownEndsAt.trim().slice(0, 40) : '',
      rollingHours: Math.max(0, Math.min(8760, Number(item.rollingHours) || 0)),
      imageMode: VALID_IMAGE_MODES.has(item.imageMode) ? item.imageMode : 'gift-art',
      imageUrl: sanitizePromoUrl(item.imageUrl, true),
      imageAlt: String(item.imageAlt || '').trim().slice(0, 100),
      gradientPreset: typeof item.gradientPreset === 'string' ? item.gradientPreset.trim().slice(0, 40) : 'ocean-offer',
      bgFrom: HEX_RE.test(String(item.bgFrom || '').trim()) ? item.bgFrom.trim().toLowerCase() : '#04234d',
      bgVia: HEX_RE.test(String(item.bgVia || '').trim()) ? item.bgVia.trim().toLowerCase() : '#063d6e',
      bgTo: HEX_RE.test(String(item.bgTo || '').trim()) ? item.bgTo.trim().toLowerCase() : '#0b6880',
      highlightColor: HEX_RE.test(String(item.highlightColor || '').trim()) ? item.highlightColor.trim().toLowerCase() : '#d946ef',
      eyebrowColor: HEX_RE.test(String(item.eyebrowColor || '').trim()) ? item.eyebrowColor.trim().toLowerCase() : '#22d3ee',
      ctaBgColor: HEX_RE.test(String(item.ctaBgColor || '').trim()) ? item.ctaBgColor.trim().toLowerCase() : '',
      delaySeconds: Math.max(0, Math.min(60, Number(item.delaySeconds) || 0)),
      frequency: VALID_FREQUENCIES.has(item.frequency) ? item.frequency : 'always-per-load',
      dismissible: item.dismissible !== undefined ? Boolean(item.dismissible) : true,
      priority: Number.isFinite(Number(item.priority)) ? Number(item.priority) : idx + 1,
      updatedAt: typeof item.updatedAt === 'string' && item.updatedAt.trim() ? item.updatedAt : new Date().toISOString(),
      ...(item.placement === 'top-bar' && announcementMessageFields(item.messageDocument)),
    }));

  return {
    promotions,
    updatedAt: new Date().toISOString(),
  };
}

async function promotionResponse(control, discounts) {
  const promotions = control.config?.promotions;
  if (!Array.isArray(promotions)) return control;
  const now = Date.now();
  const eligible = promotions.filter((promo) =>
    promo?.discountId && promo.enabled &&
    (!promo.startsAt || Date.parse(promo.startsAt) <= now) &&
    (!promo.endsAt || Date.parse(promo.endsAt) >= now)
  );
  if (!eligible.length) return control;

  const ids = [...new Set(eligible.map((promo) => promo.discountId))];
  // Account-specific offers are delivered through the authenticated offer endpoint.
  const records = discounts || await readPromotionDiscounts(ids).catch(() => []);
  const available = new Map(records
    .filter((discount) => !discount.system_key && discount.audience !== 'selected_users' && discountStatus(discount, now) === 'Available')
    .map((discount) => [discount.id, discount]));
  const eligiblePromos = new Set(eligible);
  return {
    ...control,
    config: {
      ...control.config,
      promotions: promotions.map((promo) => {
        const discount = eligiblePromos.has(promo) && available.get(promo.discountId);
        return discount ? {
          ...promo,
          discount: {
            code: discount.code,
            discountType: discount.discount_type,
            discountValue: discount.discount_value,
            audience: discount.audience,
            expiresAt: discount.expires_at,
          },
        } : promo;
      }),
    },
  };
}

/**
 * PUT /api/ui-control/:controlKey — creates or updates a real-time UI control row.
 */
export const saveUiControlByKey = asyncHandler(async (req, res) => {
  const controlKey = req.params.controlKey.toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(controlKey)) return sendError(res, 'Invalid UI control key.', 400);
  const { featureGroup, label, isEnabled = true, config } = req.body || {};
  const rawConfig = config && typeof config === 'object' ? config : {};
  const isTheme = controlKey === 'site_theme';
  if (isTheme && rawConfig.customThemes?.length > 24) return sendError(res, 'Use up to 24 custom themes.');
  if (controlKey === 'site_promotions' && rawConfig.promotions?.length > 40) return sendError(res, 'Use up to 40 promotions.');
  let sanitizedConfig = isTheme
    ? sanitizeSiteThemePayload(rawConfig)
    : controlKey === 'site_promotions'
      ? sanitizePromotionsPayload(rawConfig)
      : rawConfig;
  if (controlKey === SITE_SUPPORT_CONTROL) {
    const chatUrl = getTawkChatUrl(rawConfig.chatUrl);
    const revision = rawConfig.revision;
    if (typeof req.body?.isEnabled !== 'boolean' || !Number.isSafeInteger(revision) || revision < 0) {
      return sendError(res, 'Reload the chat connection before saving.');
    }
    if (!chatUrl && (rawConfig.chatUrl || isEnabled)) {
      return sendError(res, 'Enter a valid tawk.to widget code or Direct Chat Link.', 400);
    }
    const connection = await saveSupportConnection({ chatUrl, isEnabled, revision });
    writeAdminAuditLog({ adminUserId: req.user.id, action: 'update_support_connection', targetType: 'ui_controls',
      targetKey: controlKey, details: { isEnabled }, ipAddress: req.ip }).catch(() => {});
    return sendSuccess(res, connection, 'Support connection saved.');
  }
  if (controlKey === SITE_FAVICON_CONTROL) {
    const { image } = rawConfig;
    if (image !== '' && !readFaviconPng(image)) {
      return sendError(res, 'Choose a valid favicon image.', 400);
    }
    sanitizedConfig = { image };
  }
  if (controlKey === SITE_SEARCH_VISIBILITY_CONTROL) {
    if (typeof req.body?.isEnabled !== 'boolean') return sendError(res, 'Choose whether to block search indexing.', 400);
    sanitizedConfig = {};
  }
  let linkedDiscounts;
  if (controlKey === 'site_promotions') {
    const announcements = sanitizedConfig.promotions.filter((promo) => promo.placement === 'top-bar');
    if (announcements.some((promo) => !promo.description)) {
      return sendError(res, 'Enter a message for each announcement bar.', 400);
    }
    if (announcements.some((promo) => promo.description.length > ANNOUNCEMENT_MESSAGE_LIMIT)) {
      return sendError(res, `Announcement messages can be up to ${ANNOUNCEMENT_MESSAGE_LIMIT} characters.`, 400);
    }
    if (announcements.some((promo) => promo.countryScope === 'specific' && !promo.targetCountries.length)) {
      return sendError(res, 'Select at least one country for each country-specific announcement bar.', 400);
    }
    if (announcements.some(({ startsAt, endsAt }) =>
      (startsAt && !Number.isFinite(Date.parse(startsAt))) ||
      (endsAt && !Number.isFinite(Date.parse(endsAt))) ||
      (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt))
    )) {
      return sendError(res, 'Enter a valid announcement schedule with the end time after the start time.', 400);
    }
    const linkedPromotions = sanitizedConfig.promotions.filter((promo) => promo.discountId);
    if (linkedPromotions.length) {
      linkedDiscounts = await readPromotionDiscounts([...new Set(linkedPromotions.map((promo) => promo.discountId))]);
    }
  }
  const resolvedGroup = featureGroup || (
    isTheme
      ? 'theme'
      : controlKey === 'site_promotions'
        ? 'promotions'
        : 'general'
  );
  const control = {
    controlKey,
    featureGroup: resolvedGroup,
    label: label || controlKey,
    isEnabled: controlKey === SITE_FAVICON_CONTROL ? Boolean(sanitizedConfig.image) : Boolean(isEnabled),
    config: sanitizedConfig,
  };
  const updated = isTheme || controlKey === 'site_promotions'
    ? await saveRecyclableUiControl({
      ...control, eventSchedules: rawConfig.eventSchedules, expectedRevision: rawConfig.revision ?? 0, linkedDiscounts,
    })
    : await upsertUiControl(control);
  if (controlKey === SITE_SEARCH_VISIBILITY_CONTROL) invalidateSiteSearchVisibility();
  writeAdminAuditLog({
    adminUserId: req.user?.id || null,
    action: 'upsert_ui_control',
    targetType: 'ui_controls',
    targetKey: controlKey,
    details: { featureGroup: featureGroup || 'general', isEnabled: updated?.isEnabled },
    ipAddress: req.ip,
  }).catch(() => {});
  const response = controlKey === 'site_promotions' ? await promotionResponse(updated, linkedDiscounts) : updated;
  return sendSuccess(res, response, 'Saved UI control record');
});

export const getUiRecycleBin = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { controlKey, collection } = req.params;
  if (!isRecyclableCollection(controlKey, collection)) return sendError(res, 'Recycle Bin not found.', 404);
  return sendSuccess(res, await listUiRecycleItems(controlKey, collection));
});

export const changeUiRecycleBinItem = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { controlKey, collection, id } = req.params;
  if (!isRecyclableCollection(controlKey, collection)) return sendError(res, 'Recycle Bin not found.', 404);
  const purging = req.method === 'DELETE';
  await (purging ? purgeUiRecycleItem : restoreUiRecycleItem)(controlKey, collection, id);
  writeAdminAuditLog({
    adminUserId: req.user.id, action: purging ? 'purge_ui_control_item' : 'restore_ui_control_item', targetType: 'ui_controls',
    targetKey: controlKey, details: { collection, id }, ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, { id }, purging ? 'Item permanently deleted.' : 'Item restored.');
});
