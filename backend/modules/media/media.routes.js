import { json, Router } from 'express';
import { optionalAuth, requireAuth, requireDashboardPermission } from '../auth/auth.middleware.js';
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

mediaRouter.get('/library', requireLibraryAccess, getMediaLibrary);
mediaRouter.delete('/library/:id', requireDashboardPermission('file-manager.delete'), deleteMediaLibraryFile);
mediaRouter.get('/', requireAuth, getUserMediaList);
mediaRouter.get('/file/:assetKey', streamMediaBlob);
mediaRouter.get('/voice/:assetKey', optionalAuth, streamVoiceStorageFile);
mediaRouter.post('/upload', requireDashboardPermission('file-manager', 'questions', 'promotions'), json({ limit: '34mb' }), uploadMediaBlob);
mediaRouter.post('/', requireAuth, createMediaMetadata);

export default mediaRouter;
