import { json, Router } from 'express';
import { requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  createMediaMetadata,
  getMediaLibrary,
  getUserMediaList,
  streamMediaBlob,
  streamVoiceStorageFile,
  uploadMediaBlob,
} from './media.controller.js';

const mediaRouter = Router();

mediaRouter.get('/library', requireSuperAdmin, getMediaLibrary);
mediaRouter.get('/', requireAuth, getUserMediaList);
mediaRouter.get('/file/:assetKey', streamMediaBlob);
mediaRouter.get('/voice/:assetKey', streamVoiceStorageFile);
mediaRouter.post('/upload', requireSuperAdmin, json({ limit: '12mb' }), uploadMediaBlob);
mediaRouter.post('/', requireAuth, createMediaMetadata);

export default mediaRouter;
