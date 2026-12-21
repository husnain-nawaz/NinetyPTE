import { json, Router } from 'express';
import { requireStudentPortal, requireDashboardPermission, requireSuperAdmin } from '../auth/auth.middleware.js';
import { isGradingMediaKey } from './managedMediaReference.js';
import { downloadMediaLibraryArchive } from './mediaArchive.js';
import {
  createMediaMetadata,
  deleteMediaLibraryFile,
  getMediaLibrary,
  getUserMediaList,
  streamMediaBlob,
  streamVoiceStorageFile,
  uploadMediaBlob,
} from './media.controller.js';

const mediaRouter = Router();

const requireLibraryAccess = requireDashboardPermission('file-manager', 'questions', 'pages', 'blog', 'puck-editor', 'promotions');

function protectGradingMedia(req, res, next) {
  if (!isGradingMediaKey(req.params.assetKey)) return next();
  res.setHeader('Cache-Control', 'private, no-store');
  return requireSuperAdmin(req, res, next);
}

mediaRouter.get('/library', requireLibraryAccess, getMediaLibrary);
mediaRouter.get('/library/download', requireDashboardPermission('file-manager'), downloadMediaLibraryArchive);
mediaRouter.delete('/library/:id', requireDashboardPermission('file-manager.delete'), deleteMediaLibraryFile);
mediaRouter.get('/', requireStudentPortal, getUserMediaList);
mediaRouter.get('/file/:assetKey', protectGradingMedia, streamMediaBlob);
mediaRouter.get('/voice/:assetKey', requireStudentPortal, streamVoiceStorageFile);
mediaRouter.post('/upload', requireDashboardPermission('file-manager', 'questions', 'promotions'), json({ limit: '34mb' }), uploadMediaBlob);
mediaRouter.post('/', requireStudentPortal, createMediaMetadata);

export default mediaRouter;
