import { Router } from 'express';
import * as MatchController from './match.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize, optionalAuth } from '../../middlewares/auth.js';
import { idParamSchema } from '../../utils/commonSchemas.js';
import {
  createMatchSchema,
  bulkCreateMatchSchema,
  updateMatchSchema,
  updateStatusSchema,
  listMatchSchema,
  scorecardSchema,
} from './match.validation.js';

const router = Router();
const adminOnly = [authenticate, authorize('admin')];
const staff = [authenticate, authorize('admin', 'operator')];

// Staff
router.get('/summary', authenticate, MatchController.summary);

// Public (admin-only states are masked for visitors)
router.get('/', optionalAuth, validate(listMatchSchema, 'query'), MatchController.list);
router.get('/code/:code', optionalAuth, MatchController.getByCode);
router.get('/:id', optionalAuth, validate(idParamSchema, 'params'), MatchController.getOne);

// Admin
router.post('/', adminOnly, validate(createMatchSchema), MatchController.create);
router.post('/bulk', adminOnly, validate(bulkCreateMatchSchema), MatchController.bulkCreate);
router.put('/:id', adminOnly, validate(idParamSchema, 'params'), validate(updateMatchSchema), MatchController.update);
router.patch(
  '/:id/status',
  adminOnly,
  validate(idParamSchema, 'params'),
  validate(updateStatusSchema),
  MatchController.updateStatus,
);
router.delete('/:id', adminOnly, validate(idParamSchema, 'params'), MatchController.remove);
router.put('/:id/scorecard', adminOnly, validate(idParamSchema, 'params'), validate(scorecardSchema), MatchController.updateScorecard);

// Live operations (admin or broadcast operator)
router.post('/:id/live/confirm', staff, validate(idParamSchema, 'params'), MatchController.confirmLive);
router.post('/:id/end/confirm', staff, validate(idParamSchema, 'params'), MatchController.confirmEnded);

export default router;
