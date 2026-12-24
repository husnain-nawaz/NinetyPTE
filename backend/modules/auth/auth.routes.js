import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import {
  changeSuperAdminPassword,
  changeWebsiteAdministrator,
  getAuthConfig,
  getCurrentUser,
  getSessionStatus,
  getSuperAdminProfile,
  getSuperAdminProfilePhoto,
  getWebsiteAdministratorCandidate,
  getWebsiteAdministrators,
  googleDirectAuth,
  listDeletedUsers,
  listRegisteredUsers,
  readDirectoryAccount,
  readDirectoryBilling,
  readDirectoryLearning,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
  saveSuperAdminProfile,
} from './auth.controller.js';
import { readSessionUser, requireAuth, requireDashboardPermission, requireSuperAdmin, requireWebsiteOwner } from './auth.middleware.js';
import { changeUserModeration, readUserModeration } from './userModeration.controller.js';
import {
  readWorkspaceCollection, readWorkspaceOverview, readWorkspaceSubscriptionAccess, streamWorkspaceRecording, updateWorkspaceTicket,
} from './userWorkspace.controller.js';

const authRouter = Router();
const authTrafficLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 240,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || req.socket.remoteAddress),
  message: { success: false, message: 'Too many authentication requests. Please try again later.' },
});
const loginAttempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase().slice(0, 190)
    : ipKeyGenerator(req.ip || req.socket.remoteAddress),
  message: { success: false, message: 'Too many sign-in attempts. Please try again later.' },
});
const passwordChangeAttempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  message: { success: false, message: 'Too many password change attempts. Please try again later.' },
});

authRouter.get('/config', getAuthConfig);
authRouter.get('/session', readSessionUser, getSessionStatus);
authRouter.post('/register', authTrafficLimit, registerUser);
authRouter.post('/login', authTrafficLimit, loginAttempts, loginUser);
authRouter.post('/google', authTrafficLimit, googleDirectAuth);
authRouter.post('/forgot-password', authTrafficLimit, requestPasswordReset);
authRouter.get('/me', requireAuth, getCurrentUser);
authRouter.get('/me/super-admin-profile', requireSuperAdmin, getSuperAdminProfile);
authRouter.patch('/me/super-admin-profile', authTrafficLimit, requireSuperAdmin, saveSuperAdminProfile);
authRouter.get('/me/super-admin-profile/photo/:photoKey', requireSuperAdmin, getSuperAdminProfilePhoto);
authRouter.post('/me/super-admin-profile/password', authTrafficLimit, requireSuperAdmin, passwordChangeAttempts, changeSuperAdminPassword);
authRouter.use('/website-administrators', requireWebsiteOwner);
authRouter.get('/website-administrators', getWebsiteAdministrators);
authRouter.get('/website-administrators/candidate', getWebsiteAdministratorCandidate);
authRouter.patch('/website-administrators/:userId', authTrafficLimit, changeWebsiteAdministrator);
authRouter.get('/users', requireDashboardPermission('users'), listRegisteredUsers);
authRouter.get('/users/deleted', requireSuperAdmin, listDeletedUsers);
authRouter.get('/users/:userId', requireDashboardPermission('users'), readDirectoryAccount);
authRouter.get('/users/:userId/learning', requireDashboardPermission('users'), readDirectoryLearning);
authRouter.get('/users/:userId/billing', requireDashboardPermission('users.billing'), readDirectoryBilling);
authRouter.get('/users/:userId/workspace', requireDashboardPermission('users'), readWorkspaceOverview);
authRouter.get('/users/:userId/workspace/subscription-access', requireDashboardPermission('users.billing'), readWorkspaceSubscriptionAccess);
authRouter.get('/users/:userId/workspace/evaluations/:recordId/recording', requireDashboardPermission('users.learning-content'), streamWorkspaceRecording);
authRouter.patch('/users/:userId/workspace/tickets/:recordId', requireDashboardPermission('users.support'), updateWorkspaceTicket);
authRouter.get('/users/:userId/workspace/:collection/:recordId?', requireDashboardPermission('users'), readWorkspaceCollection);
authRouter.get('/users/:userId/moderation', requireSuperAdmin, readUserModeration);
authRouter.patch('/users/:userId/moderation', requireSuperAdmin, changeUserModeration);
authRouter.post('/logout', logoutUser);

export default authRouter;
