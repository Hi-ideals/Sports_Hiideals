import { Router } from 'express';
import * as VideoController from './video.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize, optionalAuth } from '../../middlewares/auth.js';
import { linkVideoSchema, videoParamsSchema } from './video.validation.js';

// Mounted at /api/matches/:matchId/videos
const router = Router({ mergeParams: true });
const params = validate(videoParamsSchema, 'params');
const adminOnly = [authenticate, authorize('admin')];

// Public: only published replays/highlights. Staff: everything with publishing checks.
router.get('/', optionalAuth, params, VideoController.list);
router.post('/', adminOnly, params, validate(linkVideoSchema), VideoController.link);
router.post('/:videoId/refresh', adminOnly, params, VideoController.refresh);
router.post('/:videoId/unpublish', adminOnly, params, VideoController.unpublish);
router.post('/:videoId/retry', adminOnly, params, VideoController.retry);
router.delete('/:videoId', adminOnly, params, VideoController.unlink);

export default router;
