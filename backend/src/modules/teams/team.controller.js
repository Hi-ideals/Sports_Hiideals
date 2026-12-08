import * as TeamService from './team.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

export const listByTournament = async (req, res) =>
  sendSuccess(res, await TeamService.listByTournament(Number(req.params.tournamentId)));

export const create = async (req, res) =>
  sendCreated(res, await TeamService.create(req, Number(req.params.tournamentId), req.body), 'Team created');

export const update = async (req, res) =>
  sendSuccess(res, await TeamService.update(req, Number(req.params.id), req.body), { message: 'Team updated' });

export const remove = async (req, res) => {
  await TeamService.remove(req, Number(req.params.id));
  sendSuccess(res, null, { message: 'Team deleted' });
};
