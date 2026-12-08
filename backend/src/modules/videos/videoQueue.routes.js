import { Router } from 'express';
import * as VideoController from './video.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { queueListSchema, videoIdParamSchema, mapVideoSchema, ignoreVideoSchema } from './video.validation.js';

// Mounted at /api/videos: replay queues across all matches (admin console "Replays").
const router = Router();
const staff = [authenticate, authorize('admin', 'operator')];
const adminOnly = [authenticate, authorize('admin')];
const idParam = validate(videoIdParamSchema, 'params');

router.get('/summary', staff, VideoController.queueSummary);
router.get('/', staff, validate(queueListSchema, 'query'), VideoController.listQueue);
router.post('/:id/map', adminOnly, idParam, validate(mapVideoSchema), VideoController.mapToMatch);
router.post('/:id/ignore', adminOnly, idParam, validate(ignoreVideoSchema), VideoController.setIgnored);

export default router;
