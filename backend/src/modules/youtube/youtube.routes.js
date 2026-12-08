import express, { Router } from 'express';
import * as YoutubeController from './youtube.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { idParamSchema } from '../../utils/commonSchemas.js';

const router = Router();
const adminOnly = [authenticate, authorize('admin')];

// OAuth 2.0
router.get('/connect', adminOnly, YoutubeController.connect);
router.get('/callback', YoutubeController.callback); // called by Google; protected by the one-time state
router.get('/status', authenticate, YoutubeController.status);
router.delete('/connections/:id', adminOnly, validate(idParamSchema, 'params'), YoutubeController.disconnect);

// Channel resources (used to pick a broadcast for a match)
router.get('/broadcasts', authenticate, YoutubeController.broadcasts);

// Phase 4: replay discovery
const staff = [authenticate, authorize('admin', 'operator')];
router.post('/sync', staff, YoutubeController.syncNow);
router.get('/push', staff, YoutubeController.pushStatus);
router.post('/push/subscribe', adminOnly, YoutubeController.pushSubscribe);

// Called by the WebSub hub (public). The body is Atom XML, kept raw for the HMAC check.
router.get('/notifications', YoutubeController.pushVerify);
router.post(
  '/notifications',
  express.text({ type: () => true, limit: '256kb' }),
  YoutubeController.pushReceive,
);

export default router;
