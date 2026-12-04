import { Router } from 'express';
import {
  getAuthConfig,
  getCurrentUser,
  getSessionStatus,
  googleDirectAuth,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
} from './auth.controller.js';
import { optionalAuth, requireAuth } from './auth.middleware.js';

const authRouter = Router();

authRouter.get('/config', getAuthConfig);
authRouter.get('/session', optionalAuth, getSessionStatus);
authRouter.post('/register', registerUser);
authRouter.post('/login', loginUser);
authRouter.post('/google', googleDirectAuth);
authRouter.post('/forgot-password', requestPasswordReset);
authRouter.get('/me', requireAuth, getCurrentUser);
authRouter.post('/logout', logoutUser);

export default authRouter;
