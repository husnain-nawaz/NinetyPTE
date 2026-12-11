import { Router } from 'express';
import { requireDashboardPermission, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  getAllUiControls,
  getUiControlByKey,
  getVisitorGeoInfo,
  saveUiControlByKey,
} from './uiControl.controller.js';

const uiControlRouter = Router();

uiControlRouter.get('/visitor-geo', getVisitorGeoInfo);
uiControlRouter.get('/', getAllUiControls);
uiControlRouter.get('/:controlKey', getUiControlByKey);
const requireTheme = requireDashboardPermission('theme');
const requirePromotions = requireDashboardPermission('promotions');

uiControlRouter.put('/:controlKey', (req, res, next) => {
  if (req.params.controlKey === 'site_theme') return requireTheme(req, res, next);
  if (req.params.controlKey === 'site_promotions') return requirePromotions(req, res, next);
  return requireSuperAdmin(req, res, next);
}, saveUiControlByKey);

export default uiControlRouter;
