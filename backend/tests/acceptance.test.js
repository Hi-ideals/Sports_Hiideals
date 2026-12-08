/**
 * Acceptance tests: SRS section 11 (criteria 1-10) and section 12 (error handling),
 * run end-to-end through the HTTP API against the test database.
 *
 * The tests share one scenario and run in order, like a real tournament day:
 * 30 fixtures are created, broadcasts linked, matches go live (concurrently),
 * end, are archived by YouTube and published as replays.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  installYoutubeFake, startApp, resetDatabase, createUser, client, yt, broadcast, setLifecycle, video, processingArchive,
  signedNotification, eventually, GOOD_CODE, CHANNEL_ID, CHANNEL_TITLE,
} from './helpers.js';

installYoutubeFake();

let app;
let api;
let db;
let admin; // token
let operator; // token
let tournament;
const M = {}; // match code -> match row
const bid = (n) => `HPLbcast${String(n).padStart(3, '0')}`; // 11-char broadcast / video ID
const code = (n) => `HPL26-M${String(n).padStart(2, '0')}`;
const job = async (name, token = operator) => {
  const r = await api.post(`/system/jobs/${name}/run`, undefined, { token });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.data;
};
const publicMatch = async (n) => (await api.get(`/matches/code/${code(n)}`)).body.data;
const staffMatch = async (n) => (await api.get(`/matches/${M[code(n)].id}`, { token: admin })).body.data;
const publicVideos = async (n) => (await api.get(`/matches/${M[code(n)].id}/videos`)).body.data;
const staffVideos = async (n) => (await api.get(`/matches/${M[code(n)].id}/videos`, { token: admin })).body.data;
/** Pretend the backoff time has passed for every scheduled re-check. */
const timeTravel = () => db.query('UPDATE match_videos SET next_check_at = NOW() WHERE next_check_at > NOW()');
const count = async (sql, params) => (await db.query(sql, params)).rows[0].n;

before(async () => {
  yt.reset();
  app = await startApp();
  db = app.db;
  api = client(app.base);
  await resetDatabase(db);
  await createUser(db, { name: 'Test Admin', email: 'admin@test.local', password: 'Admin@12345', role: 'admin' });
  await createUser(db, { name: 'Test Operator', email: 'operator@test.local', password: 'Operator@123', role: 'operator' });
  admin = await api.login('admin@test.local', 'Admin@12345');
  operator = await api.login('operator@test.local', 'Operator@123');
});

after(async () => {
  await app?.close();
});

// =====================================================================================
test('AC1: admin creates a tournament with 30 fixtures, each with a unique match code', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const t = await api.post(
    '/tournaments',
    { name: 'Hi Ideals Premier League', code_prefix: 'hpl26', venue: 'Hi Ideals Ground', start_date: today, end_date: '2027-01-31', status: 'ongoing' },
    { token: admin },
  );
  assert.equal(t.status, 201, JSON.stringify(t.body));
  tournament = t.body.data;
  assert.equal(tournament.code_prefix, 'HPL26');

  const dup = await api.post('/tournaments', { name: 'Copy', code_prefix: 'HPL26' }, { token: admin });
  assert.equal(dup.status, 409, 'code prefix is unique');
  assert.equal((await api.post('/tournaments', { name: 'Nope', code_prefix: 'XX1' }, { token: operator })).status, 403);
  assert.equal((await api.post('/tournaments', { name: 'Nope', code_prefix: 'XX1' })).status, 401);

  const teams = [];
  for (const [name, short] of [['Blasters', 'BLA'], ['Hawks', 'HAW'], ['Mariners', 'MAR'], ['Bulls', 'BUL'], ['Strikers', 'STR'], ['Dynamos', 'DYN'], ['Kings', 'KIN'], ['Mavericks', 'MAV']]) {
    const r = await api.post(`/tournaments/${tournament.id}/teams`, { name, short_name: short }, { token: admin });
    assert.equal(r.status, 201);
    teams.push(r.body.data.id);
  }

  // 30 fixtures between one hour ago and one hour from now (a busy test day).
  const start = Date.now() - 3600000;
  const fixtures = Array.from({ length: 30 }, (_, i) => ({
    team_a_id: teams[i % 8],
    team_b_id: teams[(i + 1 + Math.floor(i / 8)) % 8 === i % 8 ? (i + 2) % 8 : (i + 1 + Math.floor(i / 8)) % 8],
    scheduled_at: new Date(start + i * 4 * 60000).toISOString(),
  }));
  const bulk = await api.post('/matches/bulk', { tournament_id: tournament.id, fixtures }, { token: admin });
  assert.equal(bulk.status, 201, JSON.stringify(bulk.body));

  const list = await api.get(`/tournaments/${tournament.id}/matches?limit=100`);
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 30);
  for (const m of list.body.data) M[m.match_code] = m;
  const codes = Object.keys(M);
  assert.equal(new Set(codes).size, 30, 'codes are unique');
  for (let n = 1; n <= 30; n += 1) assert.ok(M[code(n)], `${code(n)} exists`);
  assert.ok(list.body.data.every((m) => m.match_status === 'UPCOMING' && m.player === null));
});

// =====================================================================================
test('AC2: the YouTube channel is authorised securely and broadcasts are associated with matches', async () => {
  // OAuth start: consent URL with a one-time state and read-only scope.
  const start = await api.get('/youtube/connect', { token: admin });
  assert.equal(start.status, 200);
  const consent = new URL(start.body.data.url);
  const state = consent.searchParams.get('state');
  assert.ok(state && state.length >= 20);
  assert.match(consent.searchParams.get('scope'), /youtube\.readonly/);
  assert.equal(consent.searchParams.get('access_type'), 'offline');
  assert.equal((await api.get('/youtube/connect', { token: operator })).status, 403, 'only admins connect channels');

  const callback = (params) => api.raw('GET', `/youtube/callback?${new URLSearchParams(params)}`, { raw: true, redirect: 'manual' });
  const forged = await callback({ code: GOOD_CODE, state: 'forged-state' });
  assert.match(forged.headers.get('location'), /error=/, 'unknown state is rejected');

  const ok = await callback({ code: GOOD_CODE, state });
  assert.match(ok.headers.get('location'), /\/admin\/youtube\?connected=/);
  const replay = await callback({ code: GOOD_CODE, state });
  assert.match(replay.headers.get('location'), /error=/, 'state is single-use');

  // Refresh token: encrypted at rest, never returned by the API.
  const cred = (await db.query('SELECT * FROM oauth_credentials')).rows[0];
  assert.equal(cred.youtube_channel_id, CHANNEL_ID);
  assert.match(cred.refresh_token_encrypted, /^v1:/);
  assert.ok(!cred.refresh_token_encrypted.includes('super-secret-refresh-token'));
  const status = await api.get('/youtube/status', { token: admin });
  const statusText = JSON.stringify(status.body);
  assert.ok(status.body.data.connections.some((c) => c.youtube_channel_title === CHANNEL_TITLE && c.status === 'active'));
  assert.ok(!statusText.includes('super-secret-refresh-token') && !statusText.includes('refresh_token'));

  // Operator links each fixture's broadcast (by link or ID). Verified on YouTube.
  for (let n = 1; n <= 30; n += 1) {
    yt.broadcasts.set(bid(n), broadcast(bid(n), { title: `[${code(n)}] Test match ${n}` }));
    const input = n % 2 ? `https://www.youtube.com/live/${bid(n)}?si=share` : bid(n);
    const r = await api.post(`/matches/${M[code(n)].id}/broadcast`, { youtube_broadcast_id: input }, { token: operator });
    assert.equal(r.status, 201, `${code(n)}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.data.youtube_broadcast_id, bid(n));
    assert.equal(r.body.data.source, 'verified');
  }
  const taken = await api.post(`/matches/${M[code(2)].id}/broadcast`, { youtube_broadcast_id: bid(1) }, { token: operator });
  assert.equal(taken.status, 409, 'a broadcast belongs to one match only');
});

// =====================================================================================
test('AC3 + AC4 + FR-17: live broadcasts show the live player on the right match pages, concurrently', async () => {
  setLifecycle(bid(1), 'live');
  setLifecycle(bid(2), 'live');
  const before = yt.calls.liveBroadcasts || 0;
  const r = await job('live-monitor');
  assert.equal(r.checked, 30, 'all 30 fixtures are in the watch window');
  assert.equal((yt.calls.liveBroadcasts || 0) - before, 1, 'one batched API call for 30 broadcasts');
  assert.deepEqual(r.changes.map((c) => c.match_code).sort(), [code(1), code(2)]);

  for (const n of [1, 2]) {
    const m = await publicMatch(n);
    assert.equal(m.match_status, 'LIVE');
    assert.equal(m.player.mode, 'live');
    assert.equal(m.player.youtube_video_id, bid(n), 'the correct broadcast for this match');
    assert.equal(m.player.embed_url, `https://www.youtube.com/embed/${bid(n)}`);
    assert.equal(m.player.watch_url, `https://www.youtube.com/watch?v=${bid(n)}`, 'fallback YouTube link');
  }
  const m3 = await publicMatch(3);
  assert.equal(m3.match_status, 'UPCOMING');
  assert.equal(m3.player, null);

  const live = await api.get(`/matches?group=live`);
  assert.equal(live.body.data.length, 2, 'two matches live at the same time');
});

test('Section 12: broadcast not detected -> operator confirms live manually; polling continues', async () => {
  const r = await api.post(`/matches/${M[code(3)].id}/live/confirm`, undefined, { token: operator });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const m = await publicMatch(3);
  assert.equal(m.match_status, 'LIVE');
  assert.equal(m.player.youtube_video_id, bid(3));
  await job('live-monitor'); // YouTube still says "ready": nothing goes backwards
  assert.equal((await publicMatch(3)).match_status, 'LIVE');
});

// =====================================================================================
test('AC5: when the broadcast ends, the match is ended / replay-processing, not "replay ready"', async () => {
  setLifecycle(bid(1), 'complete');
  yt.videos.set(bid(1), processingArchive(bid(1), `[${code(1)}] Test match 1`));

  await job('live-monitor');
  let m = await publicMatch(1);
  assert.equal(m.match_status, 'ENDED');
  assert.equal(m.player, null);

  await job('archive-check');
  m = await publicMatch(1);
  assert.equal(m.match_status, 'REPLAY_PROCESSING');
  assert.equal(m.player, null, 'no replay while YouTube is processing');
  assert.deepEqual(await publicVideos(1), []);

  const [v] = await staffVideos(1);
  assert.equal(v.check_status, 'processing');
  assert.equal(v.check_attempts, 1);
  assert.ok(new Date(v.next_check_at) > new Date(), 'a retry is scheduled');
});

test('AC6 + FR-13: a ready, embeddable archive is published automatically on the same match page', async () => {
  yt.videos.set(bid(1), video(bid(1), { title: `[${code(1)}] Test match 1`, wasLive: true }));
  await timeTravel();
  await job('archive-check');

  const m = await publicMatch(1);
  assert.equal(m.match_status, 'REPLAY_AVAILABLE');
  assert.equal(m.match_code, code(1), 'same match page');
  assert.equal(m.player.mode, 'replay');
  assert.equal(m.player.youtube_video_id, bid(1));
  assert.equal(m.player.duration_seconds, 3 * 3600 + 12 * 60 + 5);

  const vids = await publicVideos(1);
  assert.equal(vids.length, 1);
  assert.equal(vids[0].video_type, 'full_replay');
  assert.ok(!('privacy_status' in vids[0]) && !('block_reason' in vids[0]), 'public API exposes display fields only');
});

// =====================================================================================
test('AC7 + FR-15: private, non-embeddable or unprocessed videos are never shown publicly', async () => {
  setLifecycle(bid(2), 'complete');
  await job('live-monitor');
  const steps = [
    [{ privacy: 'private' }, 'blocked', /Privacy is "private"/],
    [{ embeddable: false }, 'blocked', /Embedding is disabled/],
    [{ processing: 'processing', upload: 'uploaded', duration: 'P0D' }, 'processing', /Processing status/],
  ];
  for (const [change, state, reason] of steps) {
    yt.videos.set(bid(2), video(bid(2), { title: 'M02 archive', wasLive: true, ...change }));
    await timeTravel();
    await job('archive-check');
    const m = await publicMatch(2);
    assert.equal(m.player, null, JSON.stringify(change));
    assert.notEqual(m.match_status, 'REPLAY_AVAILABLE');
    assert.deepEqual(await publicVideos(2), []);
    const [v] = await staffVideos(2);
    assert.equal(v.check_status, state);
    assert.ok(v.eligibility.reasons.some((r) => reason.test(r)), `admin sees the exact reason: ${v.eligibility.reasons}`);
  }

  // Fixed on YouTube -> published.
  yt.videos.set(bid(2), video(bid(2), { title: 'M02 archive', wasLive: true, privacy: 'unlisted' }));
  await timeTravel();
  await job('archive-check');
  assert.equal((await publicMatch(2)).player.mode, 'replay');

  // Made private AFTER publishing -> withdrawn at the next check.
  yt.videos.set(bid(2), video(bid(2), { title: 'M02 archive', wasLive: true, privacy: 'private' }));
  await timeTravel();
  const r = await job('archive-check');
  assert.equal(r.withdrawn.length, 1);
  const m = await publicMatch(2);
  assert.equal(m.match_status, 'REPLAY_PROCESSING');
  assert.equal(m.player, null);
  assert.deepEqual(await publicVideos(2), []);

  yt.videos.set(bid(2), video(bid(2), { title: 'M02 archive', wasLive: true }));
  await timeTravel();
  await job('archive-check');
  assert.equal((await publicMatch(2)).match_status, 'REPLAY_AVAILABLE');
});

// =====================================================================================
test('AC8: repeated polling and duplicate notifications never create duplicate records', async () => {
  // A highlights upload that is announced by push AND found by the playlist scan.
  const hl = 'HPLhigh0001';
  yt.videos.set(hl, video(hl, { title: `${code(1)} Highlights` }));
  yt.uploads = [{ id: hl, at: new Date().toISOString() }, { id: bid(1), at: new Date().toISOString() }];

  const counts = async () => ({
    broadcasts: await count('SELECT COUNT(*)::int n FROM match_broadcasts'),
    videos: await count('SELECT COUNT(*)::int n FROM match_videos'),
  });

  const secret = 'websub-test-secret-0123456789';
  const { xml, sig } = signedNotification(secret, hl);
  const send = () => api.post('/youtube/notifications', xml, { headers: { 'Content-Type': 'application/atom+xml', 'X-Hub-Signature': sig } });
  const results = await Promise.all([send(), send(), send()]);
  assert.ok(results.every((r) => r.status === 204));
  const row = await eventually(async () => (await db.query('SELECT * FROM match_videos WHERE youtube_video_id = $1', [hl])).rows[0]?.is_published && true);
  assert.ok(row, 'highlights published from the push notification');
  assert.equal(await count('SELECT COUNT(*)::int n FROM match_videos WHERE youtube_video_id = $1', [hl]), 1);
  const stored = (await db.query('SELECT match_id, video_type FROM match_videos WHERE youtube_video_id = $1', [hl])).rows[0];
  assert.equal(stored.match_id, M[code(1)].id);
  assert.equal(stored.video_type, 'highlights');

  // Unsigned notification: ignored, nothing stored.
  const forged = await api.post('/youtube/notifications', xml.replace(hl, 'HPLfake0001'), { headers: { 'Content-Type': 'application/atom+xml' } });
  assert.equal(forged.status, 204);
  assert.equal(await count(`SELECT COUNT(*)::int n FROM youtube_notifications WHERE youtube_video_id = 'HPLfake0001'`), 0);

  const snapshot = await counts();
  for (let i = 0; i < 3; i += 1) {
    await job('live-monitor');
    await job('replay-sync');
    await timeTravel();
    await job('archive-check');
    await send();
  }
  // Re-linking the same broadcast to the same match is idempotent too.
  const again = await api.post(`/matches/${M[code(5)].id}/broadcast`, { youtube_broadcast_id: bid(5) }, { token: operator });
  assert.ok([200, 201].includes(again.status));
  await eventually(async () => (await db.query(`SELECT COUNT(*)::int n FROM youtube_notifications WHERE processed_at IS NULL`)).rows[0].n === 0);
  assert.deepEqual(await counts(), snapshot);
  assert.equal((await publicVideos(1)).length, 2, 'replay + highlights, no duplicates');
});

// =====================================================================================
test('AC9: admin sees every state, maps unmatched videos and retries failures (FR-14)', async () => {
  // Section 12 "wrong / missing match code": unknown code -> unmatched queue, never published.
  const unk = 'HPLunk00077';
  yt.videos.set(unk, video(unk, { title: '[HPL26-M77] Exhibition game' }));
  yt.uploads.unshift({ id: unk, at: new Date().toISOString() });
  const sync = await job('replay-sync');
  assert.deepEqual(sync.unmatched, [unk]);
  const unmatched = await api.get('/videos?queue=unmatched', { token: operator });
  assert.equal(unmatched.status, 200);
  const row = unmatched.body.data.find((v) => v.youtube_video_id === unk);
  assert.ok(row);
  assert.equal(row.match_id, null);
  assert.equal(row.is_published, false);
  assert.match(row.block_reason, /HPL26-M77/);

  assert.equal((await api.post(`/videos/${row.id}/map`, { match_id: M[code(3)].id }, { token: operator })).status, 403, 'mapping is admin-only');
  const mapped = await api.post(`/videos/${row.id}/map`, { match_id: M[code(3)].id, video_type: 'other' }, { token: admin });
  assert.equal(mapped.status, 200, JSON.stringify(mapped.body));
  assert.equal(mapped.body.data.match_code, code(3));
  assert.equal(mapped.body.data.is_published, true, 'checked and published straight after mapping');

  // Failure: the archive of M04 is rejected by YouTube.
  setLifecycle(bid(4), 'complete');
  yt.videos.set(bid(4), video(bid(4), { title: 'M04', wasLive: true, upload: 'rejected' }));
  await job('live-monitor');
  await job('archive-check');
  const staff = await staffMatch(4);
  assert.equal(staff.match_status, 'FAILED');
  assert.match(staff.status_reason, /rejected/);
  const pub = await publicMatch(4);
  assert.equal(pub.match_status, 'ENDED', 'FAILED is masked for visitors');
  assert.ok(!('status_reason' in pub));
  assert.equal(pub.player, null);

  const failedQueue = await api.get('/videos?queue=failed', { token: admin });
  const failed = failedQueue.body.data.find((v) => v.youtube_video_id === bid(4));
  assert.ok(failed);

  // The dashboard summary shows every state.
  const summary = (await api.get('/matches/summary', { token: operator })).body.data;
  assert.equal(summary.REPLAY_AVAILABLE, 2);
  assert.equal(summary.LIVE, 1);
  assert.equal(summary.FAILED, 1);
  assert.equal(summary.UPCOMING, 26);

  // Admin fixes it on YouTube and retries.
  yt.videos.set(bid(4), video(bid(4), { title: 'M04', wasLive: true }));
  const retry = await api.post(`/matches/${M[code(4)].id}/videos/${failed.id}/retry`, undefined, { token: admin });
  assert.equal(retry.status, 200, JSON.stringify(retry.body));
  assert.equal(retry.body.data.is_published, true);
  assert.equal((await publicMatch(4)).match_status, 'REPLAY_AVAILABLE');

  // Unpublish sticks; automation does not undo an admin decision.
  const unpub = await api.post(`/matches/${M[code(4)].id}/videos/${failed.id}/unpublish`, undefined, { token: admin });
  assert.equal(unpub.status, 200);
  await timeTravel();
  await job('archive-check');
  assert.equal((await publicMatch(4)).player, null);
  await api.post(`/matches/${M[code(4)].id}/videos/${failed.id}/retry`, undefined, { token: admin });
  assert.equal((await publicMatch(4)).player.mode, 'replay');
});

// =====================================================================================
test('AC10: representative 30-fixture workflow passes with traceable logs', async () => {
  // M03 was confirmed live by hand; the operator ends it by hand too.
  assert.equal((await api.post(`/matches/${M[code(3)].id}/end/confirm`, undefined, { token: operator })).status, 200);
  yt.videos.set(bid(3), processingArchive(bid(3), 'M03'));

  const rest = Array.from({ length: 26 }, (_, i) => i + 5); // M05..M30
  for (const n of rest) setLifecycle(bid(n), 'live');
  const before = yt.calls.liveBroadcasts || 0;
  await job('live-monitor');
  assert.equal((yt.calls.liveBroadcasts || 0) - before, 1, '26 concurrent live matches = 1 API call');
  const live = await api.get('/matches?group=live&limit=100');
  assert.equal(live.body.data.length, 26, '26 matches live at once, each with its own player');
  assert.ok(live.body.data.every((m) => m.player?.youtube_video_id === bid(Number(m.match_code.slice(-2)))));

  for (const n of rest) {
    setLifecycle(bid(n), 'complete');
    yt.videos.set(bid(n), processingArchive(bid(n), `[${code(n)}] archive`));
  }
  await job('live-monitor');
  let r = await job('archive-check');
  assert.ok(r.seeded >= 27, 'every ended broadcast was queued for archive checks');
  const processing = (await api.get('/matches/summary', { token: admin })).body.data;
  assert.equal(processing.REPLAY_PROCESSING, 27);

  for (const n of [3, ...rest]) yt.videos.set(bid(n), video(bid(n), { title: `[${code(n)}] archive`, wasLive: true }));
  await timeTravel();
  r = await job('archive-check');
  assert.equal(r.published.length, 27);

  const final = (await api.get('/matches/summary', { token: admin })).body.data;
  assert.equal(final.REPLAY_AVAILABLE, 30, `all 30 fixtures end with a replay: ${JSON.stringify(final)}`);
  const completed = await api.get(`/tournaments/${tournament.id}/matches?group=completed&limit=100`);
  assert.equal(completed.body.data.length, 30);
  assert.ok(completed.body.data.every((m) => m.player?.mode === 'replay'));

  // Traceable logs: every automatic step of a match is in the audit log, in order.
  const trail = await api.get(`/audit-logs?entity_type=match&entity_id=${M[code(10)].id}&limit=100`, { token: admin });
  const steps = trail.body.data
    .filter((a) => a.action === 'match.status_auto')
    .reverse()
    .map((a) => a.new_values.match_status);
  assert.deepEqual(steps, ['LIVE', 'ENDED', 'REPLAY_PROCESSING', 'REPLAY_AVAILABLE']);
  assert.ok(trail.body.data.some((a) => a.action === 'broadcast.link' && a.user_name === 'Test Operator'), 'who linked the broadcast');

  const syncTypes = (await db.query('SELECT DISTINCT sync_type FROM youtube_sync_logs')).rows.map((x) => x.sync_type);
  for (const t of ['broadcast_poll', 'archive_check', 'playlist_scan']) assert.ok(syncTypes.includes(t), `sync log has ${t}`);

  const csv = await api.raw('GET', `/audit-logs/export.csv?entity_type=match&entity_id=${M[code(10)].id}`, { token: admin, raw: true });
  assert.equal(csv.status, 200);
  const text = await csv.text();
  assert.match(text, /match\.status_auto/);
  assert.match(text, /HPL26-M10/);
});

// =====================================================================================
test('FR-16: quota usage is counted for every YouTube call', async () => {
  await eventually(async () => (await count('SELECT COALESCE(SUM(calls),0)::int n FROM youtube_quota_usage')) === yt.totalCalls());
  const used = await count('SELECT COALESCE(SUM(units),0)::int n FROM youtube_quota_usage');
  assert.equal(used, yt.totalCalls(), 'every call that reached YouTube was counted');
  const q = await api.get('/system/quota', { token: operator });
  assert.equal(q.status, 200);
  assert.ok(q.body.data.today.used > 0);
  assert.equal(q.body.data.history.length, 1);
  assert.ok(q.body.data.history[0].by_resource.liveBroadcasts > 0);
});

test('Section 12: OAuth revoked -> sync pauses, admin is alerted, reconnect resolves it', async () => {
  yt.revoked = true;
  const r = await job('replay-sync');
  assert.ok(r.errors.some((e) => /revoked or expired/.test(e)), JSON.stringify(r));
  assert.equal((await db.query('SELECT status FROM oauth_credentials')).rows[0].status, 'revoked');

  const callsBefore = yt.totalCalls();
  const paused = await job('replay-sync');
  assert.match(paused.skipped, /No YouTube channel connected/);
  assert.equal(yt.totalCalls(), callsBefore, 'no calls with a revoked token');

  await job('health-check');
  const open = (await api.get('/alerts?status=open', { token: operator })).body.data;
  const alert = open.find((a) => a.alert_key.startsWith('youtube.credential.'));
  assert.ok(alert);
  assert.equal(alert.severity, 'critical');
  assert.match(alert.title, /access lost/i);
  assert.equal((await api.get('/alerts/summary', { token: operator })).body.data.critical >= 1, true);

  // Admin reconnects the channel.
  yt.revoked = false;
  const { url } = (await api.get('/youtube/connect', { token: admin })).body.data;
  const state = new URL(url).searchParams.get('state');
  const cb = await api.raw('GET', `/youtube/callback?code=${GOOD_CODE}&state=${state}`, { raw: true, redirect: 'manual' });
  assert.match(cb.headers.get('location'), /connected=/);
  await job('health-check');
  const after = (await api.get('/alerts?status=open', { token: operator })).body.data;
  assert.ok(!after.some((a) => a.alert_key.startsWith('youtube.')), 'alert resolved automatically');
  const resolved = (await api.get('/alerts?status=resolved', { token: operator })).body.data;
  assert.ok(resolved.some((a) => a.id === alert.id && a.resolved_by === null));
});

test('Section 12: quota exhausted -> calls stop, discovery pauses, admin is alerted; work is not lost', async () => {
  const { _resetQuotaCache } = await import('../src/modules/monitoring/quota.service.js');
  const extra = 'HPLlate0001';
  yt.videos.set(extra, video(extra, { title: `${code(30)} Interview` }));
  yt.uploads.unshift({ id: extra, at: new Date().toISOString() });

  yt.quotaExceeded = true;
  const first = await job('replay-sync');
  assert.ok(first.errors.some((e) => /quota/i.test(e)), JSON.stringify(first));

  const callsBefore = yt.totalCalls();
  const skipped = await job('replay-sync');
  assert.match(skipped.skipped, /quota/i);
  const v30 = (await staffVideos(30)).find((v) => v.video_type === 'full_replay');
  const retry = await api.post(`/matches/${M[code(30)].id}/videos/${v30.id}/retry`, undefined, { token: admin });
  assert.equal(retry.status, 200);
  assert.ok(retry.body.data.warnings.some((w) => /quota/i.test(w)), 'admin is told why');
  assert.equal(yt.totalCalls(), callsBefore, 'nothing reached YouTube while the quota was used up');
  assert.equal((await publicMatch(30)).player.mode, 'replay', 'published replays stay up');

  await job('health-check');
  const q = (await api.get('/alerts?status=open&category=quota', { token: admin })).body.data[0];
  assert.equal(q?.alert_key, 'quota.daily');
  assert.equal(q.severity, 'critical');

  // Quota resets: the late upload is picked up, nothing was lost.
  yt.quotaExceeded = false;
  _resetQuotaCache();
  const resumed = await job('replay-sync');
  assert.ok(resumed.discovered.some((d) => d.startsWith(extra)), JSON.stringify(resumed));
  await job('health-check');
  assert.equal((await api.get('/alerts?status=open&category=quota', { token: admin })).body.data.length, 0);
});

// =====================================================================================
test('Security and monitoring: roles, masking, rate limiting, request IDs, health', async () => {
  assert.equal((await api.get('/matches/summary')).status, 401);
  assert.equal((await api.get('/audit-logs', { token: operator })).status, 403, 'audit trail is admin-only');
  assert.equal((await api.del(`/tournaments/${tournament.id}`, { token: operator })).status, 403);
  assert.equal((await api.get('/videos?queue=unmatched')).status, 401);
  assert.equal((await api.post('/alerts/1/resolve', undefined, { token: operator })).status, 403);

  // Draft tournaments are invisible to visitors.
  const draft = await api.post('/tournaments', { name: 'Secret Cup', code_prefix: 'SEC26', status: 'draft' }, { token: admin });
  assert.equal((await api.get(`/tournaments/${draft.body.data.id}`)).status, 404);

  // Brute-force protection on login.
  const tries = [];
  for (let i = 0; i < 6; i += 1) tries.push((await api.post('/auth/login', { email: 'intruder@test.local', password: 'wrong-password' })).status);
  assert.deepEqual(tries, [401, 401, 401, 401, 401, 429]);
  assert.equal((await api.post('/auth/login', { email: 'admin@test.local', password: 'Admin@12345' })).status, 200, 'other accounts unaffected');

  const res = await api.get('/health');
  assert.match(res.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
  assert.equal(res.headers.get('x-powered-by'), null);

  const health = await api.get('/system/health', { token: operator });
  assert.equal(health.status, 200);
  assert.equal(health.body.data.database.ok, true);
  assert.equal(health.body.data.youtube.configured, true);
  assert.ok(health.body.data.youtube.connections.some((c) => c.status === 'active'));
  assert.ok(health.body.data.jobs.list.some((j) => j.name === 'health-check'));
  assert.equal(health.body.data.queues.failed, 0);

  // WebSub hub verification: only for channels we have connected.
  const topic = encodeURIComponent(`https://www.youtube.com/xml/feeds/videos.xml?channel_id=${CHANNEL_ID}`);
  const okVerify = await api.get(`/youtube/notifications?hub.mode=subscribe&hub.topic=${topic}&hub.challenge=abc123&hub.lease_seconds=3600`);
  assert.equal(okVerify.status, 200);
  assert.equal(okVerify.body.text ?? String(okVerify.body), 'abc123');
  const other = encodeURIComponent('https://www.youtube.com/xml/feeds/videos.xml?channel_id=UCsomebodyElse');
  assert.equal((await api.get(`/youtube/notifications?hub.mode=subscribe&hub.topic=${other}&hub.challenge=x`)).status, 404);
});
