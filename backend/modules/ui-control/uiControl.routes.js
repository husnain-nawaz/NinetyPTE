import { Router } from 'express';
import { requireDashboardPermission, requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { DASHBOARD_CONTENT_KEY } from '../../shared/dashboardContent.js';
import { SIDEBAR_BANNERS_KEY } from '../../shared/sidebarBanners.js';
import { sendError } from '../../shared/apiResponse.js';
import { readDashboardContent, readDashboardContentEditor, updateDashboardContent } from './dashboardContent.controller.js';
import { readActiveSidebarBanners, readSidebarBannersEditor, updateSidebarBanners } from './sidebarBanners.controller.js';
import {
  getAccountPromotionDiscounts,
  getAllUiControls,
  getUiControlByKey,
  getUiRecycleBin,
  getVisitorGeoInfo,
  changeUiRecycleBinItem,
  saveUiControlByKey,
} from './uiControl.controller.js';

const uiControlRouter = Router();

uiControlRouter.get('/visitor-geo', getVisitorGeoInfo);
uiControlRouter.get('/site_promotions/eligible', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
}, requireStudentPortal, getAccountPromotionDiscounts);
const requireDashboardContent = requireDashboardPermission('dashboard-content');
uiControlRouter.get('/dashboard-content', requireStudentPortal, readDashboardContent);
uiControlRouter.get('/dashboard-content/editor', requireDashboardContent, readDashboardContentEditor);
uiControlRouter.put('/dashboard-content/editor', requireDashboardContent, updateDashboardContent);
const videoRecycleBin = `/:controlKey(${DASHBOARD_CONTENT_KEY})/recycle-bin/:collection(videos)`;
uiControlRouter.get(videoRecycleBin, requireDashboardContent, getUiRecycleBin);
uiControlRouter.post(`${videoRecycleBin}/:id/restore`, requireDashboardContent, changeUiRecycleBinItem);
uiControlRouter.delete(`${videoRecycleBin}/:id`, requireDashboardContent, changeUiRecycleBinItem);
const requireSidebarBanners = requireDashboardPermission('sidebar-banners');
uiControlRouter.get('/sidebar-banners', requireStudentPortal, readActiveSidebarBanners);
uiControlRouter.get('/sidebar-banners/editor', requireSidebarBanners, readSidebarBannersEditor);
uiControlRouter.put('/sidebar-banners/editor', requireSidebarBanners, updateSidebarBanners);
uiControlRouter.use('/:controlKey', (req, res, next) => [DASHBOARD_CONTENT_KEY, SIDEBAR_BANNERS_KEY].includes(req.params.controlKey.toLowerCase())
  ? sendError(res, 'UI control not found.', 404) : next());
uiControlRouter.get('/', getAllUiControls);
uiControlRouter.get('/:controlKey', getUiControlByKey);
const requirePromotions = requireDashboardPermission('promotions');

function requireControlEditor(req, res, next) {
  if (req.params.controlKey === 'site_promotions') return requirePromotions(req, res, next);
  return requireSuperAdmin(req, res, next);
}

uiControlRouter.put('/:controlKey', requireControlEditor, saveUiControlByKey);
uiControlRouter.get('/:controlKey/recycle-bin/:collection', requireControlEditor, getUiRecycleBin);
uiControlRouter.post('/:controlKey/recycle-bin/:collection/:id/restore', requireControlEditor, changeUiRecycleBinItem);
uiControlRouter.delete('/:controlKey/recycle-bin/:collection/:id', requireControlEditor, changeUiRecycleBinItem);

export default uiControlRouter;
