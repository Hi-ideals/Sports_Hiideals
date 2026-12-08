import { Router } from 'express';
import * as TournamentController from './tournament.controller.js';
import * as TeamController from '../teams/team.controller.js';
import * as MatchController from '../matches/match.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize, optionalAuth } from '../../middlewares/auth.js';
import { idParamSchema, tournamentIdParamSchema } from '../../utils/commonSchemas.js';
import {
  createTournamentSchema,
  updateTournamentSchema,
  listTournamentSchema,
} from './tournament.validation.js';
import { createTeamSchema } from '../teams/team.validation.js';
import { listMatchSchema } from '../matches/match.validation.js';

const router = Router();
const adminOnly = [authenticate, authorize('admin')];

// Public (drafts are visible to logged-in staff only)
router.get('/', optionalAuth, validate(listTournamentSchema, 'query'), TournamentController.list);
router.get('/:idOrSlug', optionalAuth, TournamentController.getOne);

// Nested: teams and match centre data for a tournament
router.get('/:tournamentId/teams', validate(tournamentIdParamSchema, 'params'), TeamController.listByTournament);
router.post(
  '/:tournamentId/teams',
  adminOnly,
  validate(tournamentIdParamSchema, 'params'),
  validate(createTeamSchema),
  TeamController.create,
);
router.get(
  '/:tournamentId/matches',
  optionalAuth,
  validate(tournamentIdParamSchema, 'params'),
  validate(listMatchSchema, 'query'),
  MatchController.listByTournament,
);

// Admin
router.post('/', adminOnly, validate(createTournamentSchema), TournamentController.create);
router.put('/:id', adminOnly, validate(idParamSchema, 'params'), validate(updateTournamentSchema), TournamentController.update);
router.delete('/:id', adminOnly, validate(idParamSchema, 'params'), TournamentController.remove);

export default router;
