import { Router } from 'express';
import { requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
import {
  createMediaMetadata,
  getUserMediaList,
  streamMediaBlob,
  uploadMediaBlob,
} from './media.controller.js';

const mediaRouter = Router();

mediaRouter.get('/', requireAuth, getUserMediaList);
mediaRouter.get('/file/:assetKey', streamMediaBlob);
mediaRouter.post('/upload', requireSuperAdmin, uploadMediaBlob);
mediaRouter.post('/', requireAuth, createMediaMetadata);

export default mediaRouter;
