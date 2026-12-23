import { Router } from 'express';
import { requireDashboardPermission, requireSuperAdmin } from '../auth/auth.middleware.js';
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
