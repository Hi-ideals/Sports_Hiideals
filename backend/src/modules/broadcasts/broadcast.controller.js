import * as BroadcastService from './broadcast.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

const ids = (req) => [Number(req.params.matchId), Number(req.params.broadcastId)];

export const list = async (req, res) => sendSuccess(res, await BroadcastService.listForMatch(Number(req.params.matchId)));

export const link = async (req, res) => {
  const { broadcast, warnings } = await BroadcastService.link(req, Number(req.params.matchId), req.body);
  sendCreated(res, { ...broadcast, warnings }, 'Broadcast linked to match');
};

export const refresh = async (req, res) => {
  const [matchId, id] = ids(req);
  const { broadcast, warnings } = await BroadcastService.refresh(req, matchId, id);
  sendSuccess(res, { ...broadcast, warnings }, { message: 'Broadcast refreshed from YouTube' });
};

export const makePrimary = async (req, res) => {
  const [matchId, id] = ids(req);
  sendSuccess(res, await BroadcastService.makePrimary(req, matchId, id), { message: 'Primary broadcast updated' });
};

export const unlink = async (req, res) => {
  const [matchId, id] = ids(req);
  await BroadcastService.unlink(req, matchId, id);
  sendSuccess(res, null, { message: 'Broadcast unlinked' });
};
