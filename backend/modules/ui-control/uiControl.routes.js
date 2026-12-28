import { Router } from 'express';
import { requireDashboardPermission, requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { DASHBOARD_CONTENT_KEY } from '../../shared/dashboardContent.js';
import { sendError } from '../../shared/apiResponse.js';
import { readDashboardContent, readDashboardContentEditor, updateDashboardContent } from './dashboardContent.controller.js';
import {
  getAllUiControls,
  getUiControlByKey,
  getUiRecycleBin,
  getVisitorGeoInfo,
  changeUiRecycleBinItem,
  saveUiControlByKey,
} from './uiControl.controller.js';

const uiControlRouter = Router();

uiControlRouter.get('/visitor-geo', getVisitorGeoInfo);
const requireDashboardContent = requireDashboardPermission('dashboard-content');
uiControlRouter.get('/dashboard-content', requireStudentPortal, readDashboardContent);
uiControlRouter.get('/dashboard-content/editor', requireDashboardContent, readDashboardContentEditor);
uiControlRouter.put('/dashboard-content/editor', requireDashboardContent, updateDashboardContent);
uiControlRouter.use('/:controlKey', (req, res, next) => req.params.controlKey.toLowerCase() === DASHBOARD_CONTENT_KEY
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
