import { json, Router } from 'express';
import { requireStudentPortal, requireDashboardPermission, requireSuperAdmin } from '../auth/auth.middleware.js';
import { requireLiveLearning } from '../learning-data/learningDataAccess.js';
import { isGradingMediaKey } from './managedMediaReference.js';
import { downloadMediaLibraryArchive } from './mediaArchive.js';
import {
  createMediaMetadata,
  getMediaLibrary,
  getMediaRecycleBin,
  getUserMediaList,
  purgeMediaLibraryFile,
  restoreMediaLibraryFile,
  streamMediaBlob,
  streamMockPreparationRecording,
  streamUserPracticeRecording,
  streamVoiceStorageFile,
  trashMediaLibraryFile,
  uploadMediaBlob,
} from './media.controller.js';

const mediaRouter = Router();

const requireLibraryAccess = requireDashboardPermission('file-manager', 'questions', 'pages', 'blog', 'puck-editor', 'promotions');
const requireFileDeletion = requireDashboardPermission('file-manager.delete');

function protectGradingMedia(req, res, next) {
  if (!isGradingMediaKey(req.params.assetKey)) return next();
  res.setHeader('Cache-Control', 'private, no-store');
  return requireSuperAdmin(req, res, next);
}

mediaRouter.get('/library', requireLibraryAccess, getMediaLibrary);
mediaRouter.get('/library/download', requireDashboardPermission('file-manager'), downloadMediaLibraryArchive);
mediaRouter.get('/library/mock-recordings/:attemptId/:assetKey', requireDashboardPermission('file-manager'), streamMockPreparationRecording);
mediaRouter.get('/library/practice-recordings/:assetKey', requireDashboardPermission('file-manager'), streamUserPracticeRecording);
mediaRouter.get('/library/recycle-bin', requireFileDeletion, getMediaRecycleBin);
mediaRouter.post('/library/:id/trash', requireFileDeletion, trashMediaLibraryFile);
mediaRouter.delete('/library/:id', requireFileDeletion, trashMediaLibraryFile);
mediaRouter.post('/library/recycle-bin/:id/restore', requireFileDeletion, restoreMediaLibraryFile);
mediaRouter.delete('/library/recycle-bin/:id', requireFileDeletion, purgeMediaLibraryFile);
mediaRouter.get('/', requireStudentPortal, requireLiveLearning, getUserMediaList);
mediaRouter.get('/file/:assetKey', protectGradingMedia, streamMediaBlob);
mediaRouter.get('/voice/:assetKey', requireStudentPortal, streamVoiceStorageFile);
mediaRouter.post('/upload', requireDashboardPermission('file-manager', 'questions', 'promotions', 'pages', 'blog', 'puck-editor', 'power-seo.edit', 'dashboard-content', 'sidebar-banners'), json({ limit: '34mb' }), uploadMediaBlob);
mediaRouter.post('/', requireStudentPortal, requireLiveLearning, createMediaMetadata);

export default mediaRouter;
