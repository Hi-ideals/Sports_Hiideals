import * as VideoService from './video.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

const ids = (req) => [Number(req.params.matchId), Number(req.params.videoId)];

export const list = async (req, res) =>
  sendSuccess(res, await VideoService.listForMatch(Number(req.params.matchId), Boolean(req.user)));

export const link = async (req, res) => {
  const { video, warnings } = await VideoService.link(req, Number(req.params.matchId), req.body);
  sendCreated(res, { ...video, warnings }, 'Video linked to match');
};

export const refresh = async (req, res) => {
  const { video, warnings } = await VideoService.refresh(req, ...ids(req));
  sendSuccess(res, { ...video, warnings }, { message: 'Video refreshed from YouTube' });
};

export const unlink = async (req, res) => {
  await VideoService.unlink(req, ...ids(req));
  sendSuccess(res, null, { message: 'Video unlinked and moved to the unmatched queue' });
};

export const unpublish = async (req, res) =>
  sendSuccess(res, await VideoService.unpublish(req, ...ids(req)), { message: 'Video unpublished. It will not be published automatically again.' });

export const retry = async (req, res) => {
  const { video, warnings } = await VideoService.retry(req, ...ids(req));
  sendSuccess(res, { ...video, warnings }, { message: 'Video checked again' });
};

// ---- /api/videos (replay queues)

export const queueSummary = async (_req, res) => sendSuccess(res, await VideoService.queueSummary());

export const listQueue = async (req, res) => {
  const { data, meta } = await VideoService.listQueue(req.validatedQuery);
  sendSuccess(res, data, { meta });
};

export const mapToMatch = async (req, res) => {
  const { video, warnings } = await VideoService.mapToMatch(req, Number(req.params.id), req.body);
  sendSuccess(res, { ...video, warnings }, { message: `Video mapped to ${video.match_code}` });
};

export const setIgnored = async (req, res) => {
  const video = await VideoService.setIgnored(req, Number(req.params.id), req.body.ignored);
  sendSuccess(res, video, { message: req.body.ignored ? 'Video ignored' : 'Video moved back to the unmatched queue' });
};
