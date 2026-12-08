import * as TournamentService from './tournament.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

const isStaff = (req) => Boolean(req.user);

export const list = async (req, res) =>
  sendSuccess(res, await TournamentService.list(req.validatedQuery, isStaff(req)));

export const getOne = async (req, res) =>
  sendSuccess(res, await TournamentService.getOne(req.params.idOrSlug, isStaff(req)));

export const create = async (req, res) =>
  sendCreated(res, await TournamentService.create(req, req.body), 'Tournament created');

export const update = async (req, res) =>
  sendSuccess(res, await TournamentService.update(req, Number(req.params.id), req.body), {
    message: 'Tournament updated',
  });

export const remove = async (req, res) => {
  await TournamentService.remove(req, Number(req.params.id));
  sendSuccess(res, null, { message: 'Tournament deleted' });
};
