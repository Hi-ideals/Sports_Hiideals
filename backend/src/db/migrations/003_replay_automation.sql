-- =====================================================================
-- Phase 4: replay discovery, readiness checks and automatic publishing
-- =====================================================================

-- check_status lifecycle for a video:
--   pending    -> waiting for its first YouTube check
--   processing -> archive not ready yet (still live / processing / no duration); retried with backoff
--   blocked    -> ready on YouTube but not allowed (private / not embeddable); rechecked slowly
--   ready      -> passed every check (published, unless auto_publish was turned off)
--   failed     -> permanent problem (upload failed / rejected / deleted / too many attempts)
--   ignored    -> admin dismissed it from the unmatched queue
ALTER TABLE match_videos
  ADD COLUMN check_status   VARCHAR(20) NOT NULL DEFAULT 'pending'
             CHECK (check_status IN ('pending', 'processing', 'blocked', 'ready', 'failed', 'ignored')),
  -- false after an admin unpublishes: automation must not republish it.
  ADD COLUMN auto_publish   BOOLEAN     NOT NULL DEFAULT TRUE,
  -- true once an admin linked / unlinked / mapped it: discovery never changes its match.
  ADD COLUMN admin_locked   BOOLEAN     NOT NULL DEFAULT FALSE,
  ADD COLUMN was_live_stream BOOLEAN    NOT NULL DEFAULT FALSE,
  ADD COLUMN youtube_published_at TIMESTAMPTZ,
  ADD COLUMN last_error     TEXT;

-- Videos linked before Phase 4 start as pending and get checked right away.
UPDATE match_videos SET next_check_at = NOW() WHERE next_check_at IS NULL;
UPDATE match_videos SET admin_locked = TRUE WHERE source IN ('manual', 'verified');

CREATE INDEX match_videos_due_idx ON match_videos (next_check_at)
  WHERE match_id IS NOT NULL AND check_status IN ('pending', 'processing', 'blocked', 'ready');

-- Cache of each connected channel's "uploads" playlist.
ALTER TABLE oauth_credentials
  ADD COLUMN uploads_playlist_id VARCHAR(64),
  ADD COLUMN push_subscribed_at  TIMESTAMPTZ,
  ADD COLUMN push_expires_at     TIMESTAMPTZ,
  ADD COLUMN push_last_error     TEXT;

-- Raw YouTube push notifications (WebSub), for idempotency and troubleshooting.
CREATE TABLE youtube_notifications (
  id                BIGSERIAL PRIMARY KEY,
  youtube_video_id  VARCHAR(64),
  youtube_channel_id VARCHAR(64),
  kind              VARCHAR(20) NOT NULL DEFAULT 'update' CHECK (kind IN ('update', 'deleted')),
  signature_valid   BOOLEAN,
  processed_at      TIMESTAMPTZ,
  result            TEXT,
  raw_body          TEXT,
  received_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX youtube_notifications_received_idx ON youtube_notifications (received_at DESC);
