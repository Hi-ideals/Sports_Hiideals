import * as YoutubeService from './youtube.service.js';
import { sendSuccess } from '../../utils/response.js';
import * as PushService from './push.service.js';
import { runJob } from '../../jobs/scheduler.js';
import { REPLAY_SYNC_JOB, ARCHIVE_CHECK_JOB } from '../../jobs/replay.jobs.js';
import { logAudit } from '../audit/audit.service.js';

/** Returns the Google consent URL; the admin UI redirects the browser to it. */
export const connect = async (req, res) => {
  const url = await YoutubeService.getConnectUrl(req.user.id);
  sendSuccess(res, { url });
};

/** Google redirects the browser here. We always redirect back to the admin YouTube page. */
export const callback = async (req, res) => {
  const { code, state, error } = req.query;
  res.redirect(await YoutubeService.handleCallback({ code, state, error }, req.ip));
};

export const status = async (_req, res) => sendSuccess(res, await YoutubeService.getStatus());

export const disconnect = async (req, res) => {
  await YoutubeService.disconnect(req, Number(req.params.id));
  sendSuccess(res, null, { message: 'YouTube channel disconnected' });
};

export const broadcasts = async (req, res) =>
  sendSuccess(
    res,
    await YoutubeService.listChannelBroadcasts({
      tournamentId: req.query.tournament_id ? Number(req.query.tournament_id) : null,
      pageToken: req.query.page_token,
    }),
  );

// ---------------------------------------------------------------- Phase 4

/** "Sync now": scan for new uploads, then check every due replay. */
export const syncNow = async (req, res) => {
  const discovery = await runJob(REPLAY_SYNC_JOB, 'manual');
  const archive = await runJob(ARCHIVE_CHECK_JOB, 'manual');
  await logAudit({ req, action: 'youtube.sync_now', entityType: 'job', newValues: { jobs: [REPLAY_SYNC_JOB, ARCHIVE_CHECK_JOB] } });
  sendSuccess(res, { discovery, archive }, { message: 'YouTube sync finished' });
};

export const pushStatus = async (_req, res) => sendSuccess(res, await PushService.pushStatus());

export const pushSubscribe = async (req, res) => {
  const result = await PushService.subscribeAll();
  await logAudit({ req, action: 'youtube.push_subscribe', entityType: 'oauth_credential', newValues: result });
  sendSuccess(res, result, { message: 'Subscription requested. The hub confirms it within a minute.' });
};

/** WebSub hub verification: echo hub.challenge for channels we have connected. */
export const pushVerify = async (req, res) => {
  const challenge = await PushService.verifyIntent({
    mode: req.query['hub.mode'],
    topic: req.query['hub.topic'],
    challenge: req.query['hub.challenge'],
    lease: req.query['hub.lease_seconds'],
  });
  if (!challenge) return res.status(404).type('text/plain').send('unknown topic');
  return res.status(200).type('text/plain').send(String(challenge));
};

/** WebSub notification. Always 204 quickly; processing happens in the background. */
export const pushReceive = async (req, res) => {
  await PushService.receiveNotification(req.body, req.get('X-Hub-Signature'));
  res.status(204).end();
};
