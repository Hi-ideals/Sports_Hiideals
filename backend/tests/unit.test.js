/** Unit tests for the pure rules (no HTTP; database untouched except quota-cache reads). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { parseYoutubeId, extractMatchCode, parseIsoDuration, mapVideo, inferVideoType } from '../src/modules/youtube/youtube.utils.js';
import { evaluateReadiness, evaluateEligibility } from '../src/modules/videos/video.eligibility.js';
import { decideCheck, backoffMinutes } from '../src/modules/videos/replay.service.js';
import { statusFromLifecycle } from '../src/modules/matches/matchLifecycle.service.js';
import { buildMatchCode } from '../src/utils/helpers.js';
import { encrypt, decrypt } from '../src/utils/crypto.js';
import { quotaDay, nextReset, levelFor, costOf } from '../src/modules/monitoring/quota.service.js';
import { parseNotification, verifySignature } from '../src/modules/youtube/push.service.js';
import pool from '../src/config/db.js';

test.after(() => pool.end());

test('match codes are <PREFIX>-M<NN> (FR-02)', () => {
  assert.equal(buildMatchCode('BT2026', 1), 'BT2026-M01');
  assert.equal(buildMatchCode('BT2026', 30), 'BT2026-M30');
  assert.equal(buildMatchCode('HPL', 120), 'HPL-M120');
});

test('YouTube IDs are accepted as bare IDs or any common link', () => {
  const id = 'dQw4w9WgXcQ';
  for (const input of [
    id,
    `https://www.youtube.com/watch?v=${id}&t=10`,
    `https://youtu.be/${id}`,
    `https://www.youtube.com/live/${id}?si=x`,
    `https://www.youtube.com/embed/${id}`,
    `youtube.com/shorts/${id}`,
    `https://studio.youtube.com/video/${id}/livestreaming`,
    `https://m.youtube.com/watch?v=${id}`,
  ]) {
    assert.equal(parseYoutubeId(input), id, input);
  }
  for (const bad of ['', null, 'not-an-id', 'https://example.com/watch?v=dQw4w9WgXcQx', 'https://vimeo.com/123']) {
    assert.equal(parseYoutubeId(bad), null, String(bad));
  }
});

test('match code is read from titles (FR-11)', () => {
  assert.equal(extractMatchCode('[BT2026-M01] Blasters vs Hawks'), 'BT2026-M01');
  assert.equal(extractMatchCode('Highlights bt2026-m07 | Final'), 'BT2026-M07');
  assert.equal(extractMatchCode('Net practice'), null);
  assert.equal(extractMatchCode(null), null);
});

test('ISO durations, video mapping and type inference', () => {
  assert.equal(parseIsoDuration('PT1H2M3S'), 3723);
  assert.equal(parseIsoDuration('P0D'), null, 'live / unprocessed has no duration');
  assert.equal(parseIsoDuration('P1DT1S'), 86401);
  const v = mapVideo({
    id: 'abcdefghijk',
    snippet: { title: '[BT2026-M02] live', channelId: 'UC1', liveBroadcastContent: 'none', publishedAt: '2026-12-01T10:00:00Z', thumbnails: { high: { url: 'x' } } },
    contentDetails: { duration: 'PT2H' },
    status: { privacyStatus: 'public', embeddable: true, uploadStatus: 'processed' },
    processingDetails: { processingStatus: 'succeeded' },
    liveStreamingDetails: { actualStartTime: '2026-12-01T10:00:00Z' },
  });
  assert.equal(v.duration_seconds, 7200);
  assert.equal(v.was_live_stream, true);
  assert.equal(v.match_code_in_title, 'BT2026-M02');
  assert.equal(inferVideoType(v), 'full_replay');
  assert.equal(inferVideoType({ title: 'Match highlights' }), 'highlights');
  assert.equal(inferVideoType({ title: 'Post-match interview' }), 'interview');
  assert.equal(inferVideoType({ title: 'Ground tour' }), 'other');
});

test('broadcast lifecycle -> match status (FR-06, FR-08)', () => {
  assert.equal(statusFromLifecycle('live'), 'LIVE');
  assert.equal(statusFromLifecycle('liveStarting'), 'LIVE');
  assert.equal(statusFromLifecycle('complete'), 'ENDED');
  assert.equal(statusFromLifecycle('revoked'), 'FAILED');
  for (const s of ['created', 'ready', 'testStarting', 'testing', undefined]) assert.equal(statusFromLifecycle(s), null);
});

// ---------------------------------------------------------------- publishing gate (AC 7)

const ready = { last_checked_at: new Date(), duration_seconds: 100, privacy_status: 'public', embeddable: true, upload_status: 'processed', processing_status: 'succeeded', live_broadcast_content: 'none' };

test('publishing gate: every condition is required (FR-12, AC 7)', () => {
  assert.equal(evaluateReadiness(ready).state, 'ready');
  assert.equal(evaluateReadiness({ ...ready, privacy_status: 'unlisted' }).state, 'ready');
  assert.equal(evaluateEligibility(ready).eligible, true);

  const cases = [
    [{ last_checked_at: null }, 'unchecked'],
    [{ privacy_status: 'private' }, 'blocked'],
    [{ privacy_status: null }, 'blocked'],
    [{ embeddable: false }, 'blocked'],
    [{ embeddable: null }, 'blocked'],
    [{ live_broadcast_content: 'live' }, 'processing'],
    [{ live_broadcast_content: 'upcoming' }, 'processing'],
    [{ upload_status: 'uploaded' }, 'processing'],
    [{ processing_status: 'processing' }, 'processing'],
    [{ duration_seconds: null }, 'processing'],
    [{ upload_status: 'rejected' }, 'failed'],
    [{ upload_status: 'deleted' }, 'failed'],
    [{ processing_status: 'terminated' }, 'failed'],
  ];
  for (const [change, expected] of cases) {
    const r = evaluateReadiness({ ...ready, ...change });
    assert.equal(r.state, expected, JSON.stringify(change));
    assert.ok(r.reasons.length > 0, 'a reason is always given');
    assert.equal(evaluateEligibility({ ...ready, ...change }).eligible, false);
  }
});

test('retry policy: backoff, live is not an attempt, max attempts, admin unpublish', () => {
  const row = { id: 1, check_attempts: 0, auto_publish: true, video_type: 'full_replay' };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 30].map(backoffMinutes), [1, 2, 4, 8, 16, 32, 60, 60]);

  const p = decideCheck(row, { ...ready, processing_status: 'processing' });
  assert.equal(p.state, 'processing');
  assert.equal(p.save.check_attempts, 1);
  assert.ok(p.save.next_check_at > new Date(), 'next check is scheduled');

  const live = decideCheck({ ...row, check_attempts: 5 }, { ...ready, live_broadcast_content: 'live' });
  assert.equal(live.save.check_attempts, 5);

  assert.equal(decideCheck({ ...row, check_attempts: 9 }, { ...ready, duration_seconds: null }, 10).state, 'failed');

  const ok = decideCheck({ ...row, check_attempts: 7 }, ready);
  assert.equal(ok.publish, true);
  assert.equal(ok.save.check_attempts, 0);

  const off = decideCheck({ ...row, auto_publish: false }, ready);
  assert.equal(off.publish, false);
  assert.equal(off.state, 'ready');
});

// ---------------------------------------------------------------- security helpers

test('refresh tokens are encrypted with AES-256-GCM and tamper-evident', () => {
  const enc = encrypt('refresh-token-value');
  assert.match(enc, /^v1:/);
  assert.ok(!enc.includes('refresh-token-value'));
  assert.notEqual(encrypt('refresh-token-value'), enc, 'random IV');
  assert.equal(decrypt(enc), 'refresh-token-value');
  const parts = enc.split(':');
  parts[3] = Buffer.from('tampered').toString('base64');
  assert.throws(() => decrypt(parts.join(':')));
});

test('push notifications: Atom parsing and HMAC signature', () => {
  const xml = '<feed><entry><yt:videoId>abcdefghijk</yt:videoId><yt:channelId>UC123</yt:channelId></entry></feed>';
  assert.deepEqual(parseNotification(xml), { kind: 'update', videoId: 'abcdefghijk', channelId: 'UC123' });
  const del = '<feed><at:deleted-entry ref="yt:video:abcdefghijk"><at:by><uri>https://www.youtube.com/channel/UC123</uri></at:by></at:deleted-entry></feed>';
  assert.deepEqual(parseNotification(del), { kind: 'deleted', videoId: 'abcdefghijk', channelId: 'UC123' });
  const secret = 's3cret-s3cret-s3cret';
  const sig = `sha1=${crypto.createHmac('sha1', secret).update(xml).digest('hex')}`;
  assert.equal(verifySignature(xml, sig, secret), true);
  assert.equal(verifySignature(`${xml} `, sig, secret), false);
  assert.equal(verifySignature(xml, 'sha1=00', secret), false);
  assert.equal(verifySignature(xml, undefined, secret), false);
  assert.equal(verifySignature(xml, sig, ''), false);
});

// ---------------------------------------------------------------- quota

test('quota: Pacific day, reset time, levels, unit costs', () => {
  assert.equal(quotaDay(new Date('2026-12-07T07:59:00Z')), '2026-12-06'); // PST = UTC-8
  assert.equal(quotaDay(new Date('2026-12-07T08:00:00Z')), '2026-12-07');
  assert.equal(nextReset(new Date('2026-12-07T08:30:00Z')).toISOString(), '2026-12-08T08:00:00.000Z');
  assert.equal(nextReset(new Date('2026-07-01T07:10:00Z')).toISOString(), '2026-07-02T07:00:00.000Z'); // PDT = UTC-7
  assert.deepEqual([0, 7999, 8000, 9499, 9500, 10000].map((u) => levelFor(u, 10000)), ['ok', 'ok', 'warning', 'warning', 'critical', 'exhausted']);
  assert.equal(levelFor(10, 10000, true), 'exhausted');
  assert.equal(costOf('videos'), 1);
  assert.equal(costOf('search'), 100);
});
