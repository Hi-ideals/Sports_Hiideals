import * as MatchService from './match.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

const isStaff = (req) => Boolean(req.user);

export const list = async (req, res) => {
  const { data, meta } = await MatchService.list(req.validatedQuery, isStaff(req));
  sendSuccess(res, data, { meta });
};

export const listByTournament = async (req, res) => {
  const filters = { ...req.validatedQuery, tournament_id: Number(req.params.tournamentId) };
  const { data, meta } = await MatchService.list(filters, isStaff(req));
  sendSuccess(res, data, { meta });
};

export const getOne = async (req, res) => sendSuccess(res, await MatchService.getOne(Number(req.params.id), isStaff(req)));

export const getByCode = async (req, res) => sendSuccess(res, await MatchService.getByCode(req.params.code, isStaff(req)));

export const summary = async (req, res) =>
  sendSuccess(res, await MatchService.summary(req.query.tournament_id ? Number(req.query.tournament_id) : null));

export const create = async (req, res) => sendCreated(res, await MatchService.create(req, req.body), 'Fixture created');

export const bulkCreate = async (req, res) =>
  sendCreated(res, await MatchService.bulkCreate(req, req.body), 'Fixtures created');

export const update = async (req, res) =>
  sendSuccess(res, await MatchService.update(req, Number(req.params.id), req.body), { message: 'Fixture updated' });

export const updateStatus = async (req, res) =>
  sendSuccess(res, await MatchService.updateStatus(req, Number(req.params.id), req.body), {
    message: 'Match status updated',
  });

export const remove = async (req, res) => {
  await MatchService.remove(req, Number(req.params.id));
  sendSuccess(res, null, { message: 'Fixture deleted' });
};

export const confirmLive = async (req, res) =>
  sendSuccess(res, await MatchService.confirmLive(req, Number(req.params.id)), { message: 'Match is now LIVE' });

export const confirmEnded = async (req, res) =>
  sendSuccess(res, await MatchService.confirmEnded(req, Number(req.params.id)), { message: 'Match marked as ended' });

export const updateScorecard = async (req, res) =>
  sendSuccess(res, await MatchService.updateScorecard(req, Number(req.params.id), req.body), { message: 'Scorecard saved' });
