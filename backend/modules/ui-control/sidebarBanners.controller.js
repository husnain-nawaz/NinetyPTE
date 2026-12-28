import { randomUUID } from 'node:crypto';
import { DASHBOARD_CONTENT_KEY, dashboardVideoSource } from '../../shared/dashboardContent.js';
import { ACTIVE_SIDEBAR_BANNER_LIMIT, SIDEBAR_BANNER_LIBRARY_LIMIT, SIDEBAR_BANNER_TRACKS, SIDEBAR_BANNERS_KEY, sidebarBannerDestination, sidebarBannerMediaUrl } from '../../shared/sidebarBanners.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { isGradingMediaKey, libraryAssetKey } from '../media/managedMediaReference.js';
import { findUiControlByKey, saveSidebarBanners } from './uiControl.model.js';

const PROMOTIONS_KEY = 'site_promotions';
const emptyLineup = { banners: [], revision: 0 };
const isStudentMedia = (url) => !isGradingMediaKey(libraryAssetKey(url));

async function readVideoSources() {
  const control = await findUiControlByKey(DASHBOARD_CONTENT_KEY);
  return (control?.config.videos ?? []).filter(({ published, url, thumbnailUrl }) =>
    published && dashboardVideoSource(url)?.type === 'youtube' && isStudentMedia(thumbnailUrl));
}

export const readActiveSidebarBanners = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const track = req.query.track ?? 'academic';
  if (track !== 'academic' && track !== 'core') return sendError(res, 'Choose a valid exam track.', 400);

  const control = await findUiControlByKey(SIDEBAR_BANNERS_KEY);
  const stored = control?.config.banners ?? [];
  const candidates = stored.filter((entry) => entry.active && (!entry.track || entry.track === 'both' || entry.track === track));
  const sources = candidates.some((entry) => entry.type === 'video' && entry.sourceId) ? await readVideoSources() : [];
  const videos = new Map(sources.map((video) => [video.id, video]));
  const banners = candidates.flatMap((entry) => {
    if (entry.type !== 'video' || !entry.sourceId) return [entry];
    const video = videos.get(entry.sourceId);
    if (!video || (video.track !== track && video.track !== 'both')) return [];
    return [{ ...entry, url: video.url, thumbnailUrl: entry.thumbnailUrl || video.thumbnailUrl || '' }];
  });
  return sendSuccess(res, {
    banners: banners.slice(0, ACTIVE_SIDEBAR_BANNER_LIMIT),
    managedPromotionIds: [...new Set(stored.filter(({ type, sourceId }) => type === 'promotion' && sourceId).map(({ sourceId }) => sourceId))],
  });
});

export const readSidebarBannersEditor = asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const [control, videos] = await Promise.all([findUiControlByKey(SIDEBAR_BANNERS_KEY), readVideoSources()]);
  return sendSuccess(res, { ...(control?.config ?? emptyLineup), videos });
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
    const [previous, promotions, videos] = await Promise.all([
      findUiControlByKey(SIDEBAR_BANNERS_KEY),
      linked.some(({ type }) => type === 'promotion') ? findUiControlByKey(PROMOTIONS_KEY) : null,
      linked.some(({ type }) => type === 'video') ? readVideoSources() : [],
    ]);
    const previousById = new Map((previous?.config.banners ?? []).map((entry) => [entry.id, entry]));
    const promotionIds = new Set((promotions?.config.promotions ?? []).map(({ id }) => id));
    const videoIds = new Set(videos.map(({ id }) => id));
    for (const { id, type, sourceId, active } of linked) {
      if ((type === 'promotion' ? promotionIds : videoIds).has(sourceId)) continue;
      const saved = previousById.get(id);
      if (saved?.type === type && saved.sourceId === sourceId && (!active || saved.active)) continue;
      return sendError(res, 'The linked source is unavailable. Choose another campaign or published YouTube video.', 409);
    }
  }

  const saved = await saveSidebarBanners({ banners: cleanBanners, revision });
  writeAdminAuditLog({ adminUserId: req.user.id, action: 'update_sidebar_banners', targetType: 'ui_controls',
    targetKey: SIDEBAR_BANNERS_KEY, details: { bannerCount: cleanBanners.length, activeCount }, ipAddress: req.ip }).catch(() => {});
  return sendSuccess(res, saved);
});
