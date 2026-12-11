import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import {
  getAuthConfig,
  getCurrentUser,
  getSessionStatus,
  googleDirectAuth,
  listRegisteredUsers,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
} from './auth.controller.js';
import { optionalAuth, requireAuth, requireDashboardPermission } from './auth.middleware.js';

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

authRouter.get('/config', getAuthConfig);
authRouter.get('/session', optionalAuth, getSessionStatus);
authRouter.post('/register', authTrafficLimit, registerUser);
authRouter.post('/login', authTrafficLimit, loginAttempts, loginUser);
authRouter.post('/google', authTrafficLimit, googleDirectAuth);
authRouter.post('/forgot-password', authTrafficLimit, requestPasswordReset);
authRouter.get('/me', requireAuth, getCurrentUser);
authRouter.get('/users', requireDashboardPermission('users'), listRegisteredUsers);
authRouter.post('/logout', logoutUser);

export default authRouter;
