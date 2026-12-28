import { randomUUID } from 'node:crypto';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { DASHBOARD_CONTENT_KEY, DASHBOARD_SOCIALS, DASHBOARD_TRACKS, DASHBOARD_VIDEO_LIMIT, DASHBOARD_VIDEO_PLACEMENTS, dashboardCommunityUrl, dashboardImageUrl, dashboardSocialUrl, dashboardVideoPlacements, dashboardVideoSource } from '../../shared/dashboardContent.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { isGradingMediaKey, libraryAssetKey } from '../media/managedMediaReference.js';
import { findUiControlByKey, saveDashboardContent } from './uiControl.model.js';

export const readDashboardContent = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const track = req.query.track;
  if (!DASHBOARD_TRACKS.includes(track)) return sendError(res, 'Choose a valid exam track.', 400);
  const { config } = await findUiControlByKey(DASHBOARD_CONTENT_KEY);
  const published = config.videos.filter((video) => video.published && (video.track === track || video.track === 'both'));
  return sendSuccess(res, {
    track, communityUrl: config.community?.[track] || '', social: config.social || {},
    videos: published.filter((video) => dashboardVideoPlacements(video).showInGuide),
    dashboardVideos: published.filter((video) => dashboardVideoPlacements(video).showOnDashboard),
  });
});

export const readDashboardContentEditor = asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { config } = await findUiControlByKey(DASHBOARD_CONTENT_KEY);
  return sendSuccess(res, config);
});

export const updateDashboardContent = asyncHandler(async (req, res) => {
  const { videos, community, social, revision } = req.body || {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !Array.isArray(videos) || videos.length > DASHBOARD_VIDEO_LIMIT) {
    return sendError(res, `Reload the editor. The library supports up to ${DASHBOARD_VIDEO_LIMIT} guides.`, 400);
  }
  const cleanVideos = [];
  const ids = new Set();
  for (const item of videos) {
    const title = typeof item?.title === 'string' ? item.title.trim().slice(0, 150) : '';
    const source = dashboardVideoSource(typeof item?.url === 'string' ? item.url.trim() : '');
    if (!title || !source || ![...DASHBOARD_TRACKS, 'both'].includes(item.track) || typeof item.published !== 'boolean') {
      return sendError(res, 'Each guide needs a title, a YouTube or HTTPS MP4/WebM link, and an exam track.', 400);
    }
    const id = typeof item.id === 'string' && /^[a-f\d-]{36}$/i.test(item.id) ? item.id : randomUUID();
    if (ids.has(id)) return sendError(res, 'Each guide must have a unique ID.', 400);
    const thumbnailUrl = dashboardImageUrl(item.thumbnailUrl);
    if (item.thumbnailUrl && !thumbnailUrl) return sendError(res, 'Use an HTTPS or File Manager link for the thumbnail.', 400);
    if ([source.url, thumbnailUrl].some((url) => isGradingMediaKey(libraryAssetKey(url)))) {
      return sendError(res, 'Choose video and thumbnail media that students can access.', 400);
    }
    if (Object.keys(DASHBOARD_VIDEO_PLACEMENTS).some((key) => Object.hasOwn(item, key) && typeof item[key] !== 'boolean')) {
      return sendError(res, 'Choose valid video guide placements.', 400);
    }
    ids.add(id);
    cleanVideos.push({ id, title, url: source.url, thumbnailUrl, track: item.track, published: item.published,
      featured: item.featured === true, category: typeof item.category === 'string' ? item.category.trim().slice(0, 48) : '',
      description: typeof item.description === 'string' ? item.description.trim().slice(0, 600) : '',
      ...dashboardVideoPlacements(item),
    });
  }
  const cleanCommunity = {};
  for (const track of DASHBOARD_TRACKS) {
    const value = community?.[track] || '';
    cleanCommunity[track] = dashboardCommunityUrl(value);
    if (value && !cleanCommunity[track]) return sendError(res, 'Use a valid https://t.me/ link for the community.', 400);
  }
  const cleanSocial = {};
  for (const [key, { label }] of Object.entries(DASHBOARD_SOCIALS)) {
    const value = social?.[key] || '';
    if (!value) continue;
    const url = dashboardSocialUrl(key, value);
    if (!url) return sendError(res, `Enter a valid HTTPS ${label} link.`, 400);
    cleanSocial[key] = url;
  }
  const saved = await saveDashboardContent({ videos: cleanVideos, community: cleanCommunity, social: cleanSocial, revision });
  writeAdminAuditLog({ adminUserId: req.user.id, action: 'update_dashboard_content', targetType: 'ui_controls',
    targetKey: DASHBOARD_CONTENT_KEY, details: { videoCount: cleanVideos.length }, ipAddress: req.ip }).catch(() => {});
  return sendSuccess(res, saved);
});
