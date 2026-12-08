import { Router } from 'express';
import * as BroadcastController from './broadcast.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { linkBroadcastSchema, broadcastParamsSchema } from './broadcast.validation.js';

// Mounted at /api/matches/:matchId/broadcasts (and /broadcast, the SRS name for POST).
const router = Router({ mergeParams: true });
const params = validate(broadcastParamsSchema, 'params');
// Admins and broadcast operators may prepare broadcasts for fixtures (SRS step 2).
const staff = [authenticate, authorize('admin', 'operator')];

router.get('/', authenticate, params, BroadcastController.list);
router.post('/', staff, params, validate(linkBroadcastSchema), BroadcastController.link);
router.post('/:broadcastId/refresh', staff, params, BroadcastController.refresh);
router.post('/:broadcastId/primary', staff, params, BroadcastController.makePrimary);
router.delete('/:broadcastId', authenticate, authorize('admin'), params, BroadcastController.unlink);

export default router;
