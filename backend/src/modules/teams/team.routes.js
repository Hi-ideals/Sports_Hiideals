import { Router } from 'express';
import * as TeamController from './team.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { idParamSchema } from '../../utils/commonSchemas.js';
import { updateTeamSchema } from './team.validation.js';

// List/create live under /api/tournaments/:tournamentId/teams (see tournament.routes.js).
const router = Router();

router.use(authenticate, authorize('admin'));

router.put('/:id', validate(idParamSchema, 'params'), validate(updateTeamSchema), TeamController.update);
router.delete('/:id', validate(idParamSchema, 'params'), TeamController.remove);

export default router;
