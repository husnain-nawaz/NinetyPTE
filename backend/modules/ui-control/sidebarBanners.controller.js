import { randomUUID } from 'node:crypto';
import { ACTIVE_SIDEBAR_BANNER_LIMIT, SIDEBAR_BANNER_LIBRARY_LIMIT, SIDEBAR_BANNERS_KEY, sidebarBannerDestination, sidebarBannerMediaUrl } from '../../shared/sidebarBanners.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { isGradingMediaKey, libraryAssetKey } from '../media/managedMediaReference.js';
import { findUiControlByKey, saveSidebarBanners } from './uiControl.model.js';

export const readActiveSidebarBanners = asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const control = await findUiControlByKey(SIDEBAR_BANNERS_KEY);
  const banners = control?.config.banners ?? [];
  return sendSuccess(res, { banners: banners.filter(({ active }) => active).slice(0, ACTIVE_SIDEBAR_BANNER_LIMIT) });
});

export const readSidebarBannersEditor = asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const control = await findUiControlByKey(SIDEBAR_BANNERS_KEY);
  return sendSuccess(res, control?.config ?? { banners: [], revision: 0 });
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
    const url = sidebarBannerMediaUrl(type, item?.url);
    if (!title || !url || typeof item.active !== 'boolean') {
      return sendError(res, 'Each banner needs a title and a valid image or video link.', 400);
    }
    const thumbnailUrl = type === 'video' ? sidebarBannerMediaUrl('image', item.thumbnailUrl) : '';
    const destination = type === 'image' ? sidebarBannerDestination(item.destination) : '';
    if ((type === 'video' && item.thumbnailUrl && !thumbnailUrl) || (type === 'image' && item.destination && !destination)) {
      return sendError(res, 'Enter a valid thumbnail or destination link.', 400);
    }
    if ([url, thumbnailUrl].some((value) => isGradingMediaKey(libraryAssetKey(value)))) {
      return sendError(res, 'Choose media that is available to students.', 400);
    }
    const id = typeof item.id === 'string' && /^[a-f\d-]{36}$/i.test(item.id) ? item.id : randomUUID();
    if (ids.has(id)) return sendError(res, 'Each banner must have a unique ID.', 400);
    ids.add(id);
    cleanBanners.push({ id, title, type, url, thumbnailUrl, destination, active: item.active });
  }

  const saved = await saveSidebarBanners({ banners: cleanBanners, revision });
  writeAdminAuditLog({ adminUserId: req.user.id, action: 'update_sidebar_banners', targetType: 'ui_controls',
    targetKey: SIDEBAR_BANNERS_KEY, details: { bannerCount: cleanBanners.length, activeCount }, ipAddress: req.ip }).catch(() => {});
  return sendSuccess(res, saved);
});
