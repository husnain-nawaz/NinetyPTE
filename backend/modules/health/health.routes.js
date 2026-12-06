import { Router } from 'express';
import { optionalAuth } from '../auth/auth.middleware.js';
import { getSystemHealth } from './health.controller.js';

const healthRouter = Router();

healthRouter.get('/', optionalAuth, getSystemHealth);

export default healthRouter;
