# Hi Ideals – Cricket Live Telecast & Replay Platform

Tournament website that embeds YouTube Live for each match and automatically switches the same match page to the replay once YouTube has finished processing it.

```
backend/    Node.js + Express REST API, PostgreSQL (module-based)
frontend/   React (Vite, JavaScript) admin console + public site
```

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1. Core foundation | Schema, admin login/roles, tournaments, teams, fixtures, match codes, admin UI | ✅ Done |
| 2. YouTube integration | Google OAuth, channel connection, broadcast/video association | ✅ Done (needs Google credentials) |
| 3. Live telecast | Live lifecycle polling, live player, LIVE badge, public match centre | ✅ Done |
| 4. Replay automation | Playlist discovery, readiness checks, retries, auto publish | ✅ Done |
| 5. Production readiness | Monitoring, quota, alerts, audit log UI, security, backups, acceptance tests | ✅ Done |

## Local setup

Requirements: Node.js 20+, PostgreSQL 14+.

```bash
# Backend
cd backend
cp .env.example .env          # set DB_* , JWT_SECRET and SEED_ADMIN_*
npm install
npm run db:create             # creates DB_NAME if missing
npm run db:migrate            # applies src/db/migrations/*.sql
npm run db:seed               # first admin user
npm run db:seed -- --demo     # optional: demo tournament BT2026 (8 teams, 30 fixtures)
npm run dev                   # http://localhost:5000

# Frontend
cd frontend
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173  (admin: /admin)
```

## YouTube setup (Phase 2)

The app runs with placeholder Google settings: broadcasts and videos can be linked by ID, but they are not checked on YouTube until real credentials are set.

1. Google Cloud Console → create a project → enable **YouTube Data API v3**.
2. OAuth consent screen → add the admin's Google account as a test user.
3. Credentials → **OAuth client ID** (Web application) → authorised redirect URI `http://localhost:5000/api/youtube/callback` (use the HTTPS API domain in production).
4. Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (and `GOOGLE_REDIRECT_URI` if different) in `backend/.env`; `TOKEN_ENCRYPTION_KEY` must be 64 hex characters. Restart the API.
5. Admin → **YouTube** → *Connect YouTube channel*.

Scope requested: `youtube.readonly` (+ `openid email`). The refresh token is encrypted with AES-256-GCM and never sent to the browser.

## Live telecast (Phase 3)

- **Live monitor job** (every `LIVE_POLL_INTERVAL_SECONDS`, default 60 s) reads the primary broadcast of each LIVE match and each UPCOMING match from 12 h before to `LIVE_LOOKAHEAD_HOURS` (default 3) after its start time. Up to 50 broadcasts per `liveBroadcasts.list` call (1 quota unit). No candidates → no API call.
- YouTube lifecycle → match status: `live`/`liveStarting` → LIVE, `complete` → ENDED, `revoked` → FAILED. Automatic changes only move forward and never override an admin-set FAILED/UNMATCHED. All changes are audited.
- **Fallback:** operators can *Confirm live* / *Mark match ended* on the admin match page (needed while YouTube is not connected).
- **Public site:** `/` match centre (Live / Upcoming / Completed, refreshes every 30 s) and `/match/<CODE>` match page, which embeds `https://www.youtube.com/embed/VIDEO_ID` with a LIVE badge and a *Watch on YouTube* fallback link. It refreshes every 20 s around match time, so it switches live → ended → replay on its own.
- A private broadcast is never embedded; FAILED/UNMATCHED are never shown to visitors.
- **Jobs runner:** in-process scheduler with PostgreSQL advisory locks (only one process runs a job at a time). Redis + BullMQ can replace it at deployment without changing job code.

## Replay automation (Phase 4)

Three background jobs, all idempotent (running twice changes nothing):

| Job | Every | What it does | Quota |
|---|---|---|---|
| `replay-sync` | `REPLAY_SYNC_INTERVAL_SECONDS` (300 s) | Scans the channel's **uploads** playlist (newest first, stops at known or pre-tournament videos, max `REPLAY_SYNC_MAX_PAGES`) and each tournament's playlist; reads new videos with `videos.list` and maps them | 1 per page + 1 per 50 new videos |
| `archive-check` | `REPLAY_CHECK_INTERVAL_SECONDS` (90 s) | Re-reads every linked video whose next check is due and publishes / retries / withdraws it. Also queues the primary broadcast of every ENDED match as its full replay | 1 per 50 due videos |
| `push-renew` | 6 h (only when push is on) | Keeps the WebSub subscription alive | none |

**Mapping a discovered video**
1. Its ID is a match's broadcast ID → that match's **full replay**.
2. Its title contains a known match code (`BT2026-M07`) → that match (type from the title: highlights / interview / other; a past live stream is a full replay).
3. Code-like title with an unknown code, or a live stream during a tournament → **Unmatched** queue for an admin.
4. Anything else → stored as *ignored* so it is not read again.

Anything an admin linked, unlinked or mapped is locked: discovery never moves it.

**Publishing gate** (every check, every time): privacy public or unlisted · embeddable · upload `processed` · processing `succeeded` · not live/upcoming · has a duration.

| Result | Video | Match (full replay only) | Next check |
|---|---|---|---|
| ready | published (unless an admin unpublished it) | → REPLAY_AVAILABLE | 6 h (re-verify) |
| processing | hidden, attempt +1 (still live: no attempt) | → REPLAY_PROCESSING | backoff 1, 2, 4 … 60 min |
| blocked (private / no embed) | hidden | → REPLAY_PROCESSING | 30 min |
| failed (rejected / deleted / `REPLAY_MAX_ATTEMPTS` reached / not found 3×) | hidden | → FAILED with reason | stops; admin *Check now* |

A published replay that later fails a check (made private, deleted …) is **withdrawn at once** and the match goes back to REPLAY_PROCESSING. That is the only automatic backward step, and it is audited.

**Admin console**: *Replays* page with queues Unmatched · Processing · Blocked · Failed · Published · Ignored, *Map to match*, *Ignore/Restore*, *Check now*, *Unpublish / Publish again* and *Sync with YouTube now*. The dashboard lists every job with *Run now*.

**Push notifications (optional)**: set `PUBLIC_API_URL` (the public **https** address of the API) and `WEBSUB_SECRET` (16+ random characters), restart, then YouTube page → *Subscribe now*. YouTube then notifies `POST /api/youtube/notifications` within seconds of an upload or title change. Unsigned notifications are dropped without touching the database. A notification only triggers a normal check; polling stays on as the safety net.

## Production readiness (Phase 5)

**Monitoring** (Admin → *Monitoring*, refreshes every 30 s): overall status (ok / degraded / down), database latency and size, YouTube connection, today's quota with a 14-day chart, replay queues, open alerts and every background job. `GET /api/health` stays a small public liveness probe for the reverse proxy; the details are at `GET /api/system/health` (staff, returns 503 when down).

**YouTube quota** (FR-16): every API call is counted per resource and per **Pacific day** (YouTube resets at midnight America/Los_Angeles) in `youtube_quota_usage`, against `YOUTUBE_DAILY_QUOTA` (10,000).

| Level | Used | Effect |
|---|---|---|
| ok | < 80 % | normal |
| warning | ≥ 80 % | alert raised |
| critical | ≥ 95 % | replay discovery paused; live monitor and replay checks keep running |
| exhausted | 100 % or YouTube answered `quotaExceeded` | every YouTube call is refused (429) until the reset; checks are postponed, not failed |

**Alerts**: the `health-check` job (every `HEALTH_CHECK_INTERVAL_SECONDS`, 60 s, no quota) raises and auto-resolves alerts. An alert stays open once per problem and counts how often it was seen.
- **YouTube:** not configured, no channel connected, token revoked or expired, push errors.
- **Quota:** warning, critical or exhausted.
- **Matches:** FAILED or UNMATCHED; still not live 30 min after start; LIVE without a broadcast; replay stuck for more than `REPLAY_STUCK_HOURS` (6).
- **Replays:** unmatched videos older than 30 min, blocked videos.
- **Jobs:** 3 failures in a row, or a job that has not run for a while.

Admins and operators can *Acknowledge* an alert; only admins can *Resolve* one. New warning and critical alerts are also posted to `ALERT_WEBHOOK_URL` if it is set (Slack, Google Chat or Teams incoming webhook). The dashboard shows a banner while warning or critical alerts are open.

**Audit log** (Admin → *Audit log*, admin only): every admin action and automatic status change, with who, when, and the values before and after.
- **Filters:** action or action group, record type and id, user or *System*, date range and free text.
- **CSV export:** cells that start with `=`, `+`, `-` or `@` are neutralised, and the export itself is audited.

**Security**
- **Login limit:** after `LOGIN_MAX_ATTEMPTS` (5) failed logins for one email from one IP, login is blocked for `LOGIN_WINDOW_MINUTES` (15). A single IP is allowed 4× that across all emails. Blocked requests get 429 with `Retry-After`, and a successful login clears the count.
- **Request id:** every request gets an `X-Request-Id`, which appears in the logs and in 5xx error bodies.
- **Logs:** in production, access logs are written as JSON lines.
- **HTTPS:** with `FORCE_HTTPS=true`, plain http requests are redirected to https (behind the proxy).
- **Production start-up checks:** when `NODE_ENV=production`, the API refuses to start unless `JWT_SECRET` is at least 32 random characters, `CORS_ORIGIN` is not `*` and the Google redirect URI uses https.
- Already in place since earlier phases: helmet headers, bcrypt passwords, JWT roles, encrypted refresh tokens, HMAC-checked push notifications, and zod validation on every input.

**Backups**: `npm run db:backup` writes `backups/<db>-<time>.dump` (`pg_dump` custom format) and keeps the newest `BACKUP_KEEP` (14). It needs `pg_dump` on PATH, or set `PG_BIN` to PostgreSQL's `bin` folder. Schedule it daily with Task Scheduler or cron. To restore:
```bash
pg_restore --clean --if-exists -d cricket_live backups/<file>.dump
```

**Tests**: `npm test` (or `npm run test:unit` / `npm run test:acceptance`) from `backend/`.
- **Database:** creates and migrates a separate `<DB_NAME>_test` database (`cricket_live_test`); the runner refuses any database whose name does not end in `_test`.
- **YouTube:** replaced by an in-memory fake Google client, so no credentials or quota are needed.
- **Coverage:** the SRS acceptance criteria AC1–AC10 end to end through the HTTP API. Also quota accounting, OAuth revocation, quota exhaustion and the security/monitoring endpoints.
- **Current result:** 24 / 24 passing.

## Backend structure

```
src/
  config/        env + pg pool (withTransaction helper)
  db/            migrate.js, seed.js, createDatabase.js, backup.js, migrations/*.sql
  middlewares/   auth (JWT, roles), validate (zod), errorHandler, security (request id, https, login limiter)
  utils/         ApiError, response helpers, match-code builder
  jobs/          scheduler.js (interval + advisory lock), liveMonitor.job.js, replay.jobs.js, index.js (registration)
  modules/<name>/  <name>.routes.js → .controller.js → .service.js → .model.js (+ .validation.js)
     auth, users, tournaments, teams, matches, audit, youtube, broadcasts, videos, system, monitoring
tests/           run.js (test DB + runner), helpers.js (fake YouTube), unit.test.js, acceptance.test.js
```

## Key rules implemented

- **Match code** = `<TOURNAMENT_PREFIX>-M<NN>` (e.g. `BT2026-M01`), globally unique. The prefix is locked once fixtures exist; a match number can only change while the fixture is UPCOMING with no broadcast/video linked.
- **Match states**: `UPCOMING, LIVE, ENDED, REPLAY_PROCESSING, REPLAY_AVAILABLE, FAILED, UNMATCHED`. Public APIs mask `FAILED`/`UNMATCHED` and hide internal reasons; draft tournaments are hidden from visitors.
- **Roles**: `admin` (full write access), `operator` (read access to console, plus linking broadcasts and confirming live / ended).
- **Audit log**: every create/update/delete and manual status override is written to `audit_logs`.

## API (Phase 1)

| Method | Endpoint | Access |
|---|---|---|
| POST | /api/auth/login | public |
| GET | /api/auth/me · POST /api/auth/change-password | logged in |
| GET/POST/PUT | /api/users | admin |
| GET | /api/tournaments · /api/tournaments/:idOrSlug | public (drafts: staff) |
| POST/PUT/DELETE | /api/tournaments[/:id] | admin |
| GET/POST | /api/tournaments/:id/teams | public / admin |
| PUT/DELETE | /api/teams/:id | admin |
| GET | /api/tournaments/:id/matches · /api/matches · /api/matches/:id · /api/matches/code/:code | public |
| GET | /api/matches/summary | staff |
| POST | /api/matches · /api/matches/bulk | admin |
| PUT/DELETE | /api/matches/:id · PATCH /api/matches/:id/status | admin |

## API (Phase 2)

| Method | Endpoint | Access |
|---|---|---|
| GET | /api/youtube/connect → `{ url }` (Google consent URL) | admin |
| GET | /api/youtube/callback (Google redirect, one-time `state` check) | Google |
| GET | /api/youtube/status · /api/youtube/broadcasts | staff |
| DELETE | /api/youtube/connections/:id | admin |
| GET | /api/matches/:id/broadcasts | staff |
| POST | /api/matches/:id/broadcast(s) `{ youtube_broadcast_id, youtube_video_id?, youtube_stream_id?, make_primary? }` | admin, operator |
| POST | /api/matches/:id/broadcasts/:bid/refresh · /primary | admin, operator |
| DELETE | /api/matches/:id/broadcasts/:bid | admin |
| GET | /api/matches/:id/videos (visitors: published only) | public |
| POST | /api/matches/:id/videos `{ youtube_video_id, video_type }` · /:vid/refresh | admin |
| DELETE | /api/matches/:id/videos/:vid (moves to unmatched queue) | admin |

IDs can be given as the 11-character ID or any YouTube / YouTube Studio link. Linking is idempotent; a broadcast or video can belong to only one match. Videos are never published in Phase 2: each one shows the checks it still fails (privacy, embeddable, processing, still live, duration).

## API (Phase 3)

| Method | Endpoint | Access |
|---|---|---|
| POST | /api/matches/:id/live/confirm | admin, operator |
| POST | /api/matches/:id/end/confirm | admin, operator |
| PUT | /api/matches/:id/scorecard `{ result_text, scorecard_url, provider, external_match_id }` | admin |
| GET | /api/system/jobs (worker status + recent sync log) | staff |
| POST | /api/system/jobs/live-monitor/run | admin, operator |

Public match responses now include `player` (`{ mode: 'live'|'replay', youtube_video_id, embed_url, watch_url }` or `null`) and `scorecard`.

`GET /api/matches` filters: `tournament_id, status (comma list), group (upcoming|live|completed), stage, team_id, search, from, to, page, limit`.

## API (Phase 4)

| Method | Endpoint | Access |
|---|---|---|
| GET | /api/videos/summary (count per queue) | staff |
| GET | /api/videos?queue=unmatched\|processing\|blocked\|failed\|published\|ignored&search&tournament_id&page&limit | staff |
| POST | /api/videos/:id/map `{ match_id, video_type? }` | admin |
| POST | /api/videos/:id/ignore `{ ignored: true\|false }` (unmatched only) | admin |
| POST | /api/matches/:id/videos/:vid/unpublish (stays off until *retry*) | admin |
| POST | /api/matches/:id/videos/:vid/retry (reset attempts, publishing on, check now) | admin |
| POST | /api/youtube/sync (replay-sync + archive-check now) | admin, operator |
| GET | /api/youtube/push · POST /api/youtube/push/subscribe | staff / admin |
| GET/POST | /api/youtube/notifications (WebSub hub only) | public, HMAC-signed |
| POST | /api/system/jobs/replay-sync\|archive-check/run | admin, operator |

Linking a video (`POST /api/matches/:id/videos`) now checks it at once and publishes it if it passes.

## API (Phase 5)

| Method | Endpoint | Access |
|---|---|---|
| GET | /api/health (liveness: `{ status, database }`) | public |
| GET | /api/system/health (full status; 503 when down) | staff |
| GET | /api/system/quota?days=14 (today + daily history) | staff |
| POST | /api/system/jobs/health-check/run | admin, operator |
| GET | /api/alerts/summary · /api/alerts?status=open\|resolved\|all&severity&category&page&limit | staff |
| POST | /api/alerts/:id/acknowledge | admin, operator |
| POST | /api/alerts/:id/resolve | admin |
| GET | /api/audit-logs?action&entity_type&entity_id&user_id&from&to&search&page&limit (`action=video.` matches a group) | admin |
| GET | /api/audit-logs/facets · /api/audit-logs/export.csv (same filters) | admin |

Deployment (reverse proxy, process manager, Redis/BullMQ, containers) is planned separately.
