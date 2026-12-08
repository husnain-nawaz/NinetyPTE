import { json, Router } from 'express';
import { optionalAuth, requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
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

mediaRouter.get('/library', requireSuperAdmin, getMediaLibrary);
mediaRouter.delete('/library/:id', requireSuperAdmin, deleteMediaLibraryFile);
mediaRouter.get('/', requireAuth, getUserMediaList);
mediaRouter.get('/file/:assetKey', streamMediaBlob);
mediaRouter.get('/voice/:assetKey', optionalAuth, streamVoiceStorageFile);
mediaRouter.post('/upload', requireSuperAdmin, json({ limit: '34mb' }), uploadMediaBlob);
mediaRouter.post('/', requireAuth, createMediaMetadata);

export default mediaRouter;
