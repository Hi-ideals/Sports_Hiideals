-- =====================================================================
-- Hi Ideals Cricket Live Telecast & Replay Platform - initial schema
-- PostgreSQL 14+
-- =====================================================================

-- Keep updated_at current on every UPDATE.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- users: admin / operator accounts
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id             SERIAL PRIMARY KEY,
  name           VARCHAR(120) NOT NULL,
  email          VARCHAR(190) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role           VARCHAR(20)  NOT NULL DEFAULT 'operator'
                 CHECK (role IN ('admin', 'operator')),
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  last_login_at  TIMESTAMPTZ,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (LOWER(email));
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- tournaments
-- code_prefix (e.g. BT2026) is the prefix of every match code and is
-- globally unique, so a code such as BT2026-M01 maps to exactly one match.
-- ---------------------------------------------------------------------
CREATE TABLE tournaments (
  id                   SERIAL PRIMARY KEY,
  name                 VARCHAR(160) NOT NULL,
  slug                 VARCHAR(180) NOT NULL UNIQUE,
  season               VARCHAR(40),
  code_prefix          VARCHAR(20)  NOT NULL UNIQUE
                       CHECK (code_prefix ~ '^[A-Z0-9]{2,20}$'),
  description          TEXT,
  venue                VARCHAR(160),
  start_date           DATE,
  end_date             DATE,
  youtube_channel_id   VARCHAR(64),
  youtube_playlist_id  VARCHAR(64),
  status               VARCHAR(20)  NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'upcoming', 'ongoing', 'completed', 'archived')),
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE INDEX tournaments_status_idx ON tournaments (status);
CREATE TRIGGER tournaments_updated_at BEFORE UPDATE ON tournaments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- teams
-- ---------------------------------------------------------------------
CREATE TABLE teams (
  id             SERIAL PRIMARY KEY,
  tournament_id  INTEGER      NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  name           VARCHAR(120) NOT NULL,
  short_name     VARCHAR(12)  NOT NULL,
  logo_url       VARCHAR(500),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX teams_tournament_name_uq  ON teams (tournament_id, LOWER(name));
CREATE UNIQUE INDEX teams_tournament_short_uq ON teams (tournament_id, UPPER(short_name));
CREATE TRIGGER teams_updated_at BEFORE UPDATE ON teams
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- matches (fixtures)
-- ---------------------------------------------------------------------
CREATE TABLE matches (
  id             SERIAL PRIMARY KEY,
  tournament_id  INTEGER      NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  match_number   INTEGER      NOT NULL CHECK (match_number > 0),
  match_code     VARCHAR(40)  NOT NULL UNIQUE,
  stage          VARCHAR(30)  NOT NULL DEFAULT 'league'
                 CHECK (stage IN ('league', 'quarter_final', 'semi_final', 'final', 'other')),
  team_a_id      INTEGER      NOT NULL REFERENCES teams (id) ON DELETE RESTRICT,
  team_b_id      INTEGER      NOT NULL REFERENCES teams (id) ON DELETE RESTRICT,
  scheduled_at   TIMESTAMPTZ  NOT NULL,
  venue          VARCHAR(160),
  match_status   VARCHAR(30)  NOT NULL DEFAULT 'UPCOMING'
                 CHECK (match_status IN ('UPCOMING', 'LIVE', 'ENDED', 'REPLAY_PROCESSING',
                                         'REPLAY_AVAILABLE', 'FAILED', 'UNMATCHED')),
  status_reason  TEXT,
  status_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT matches_tournament_number_uq UNIQUE (tournament_id, match_number),
  CONSTRAINT matches_distinct_teams CHECK (team_a_id <> team_b_id)
);
CREATE INDEX matches_tournament_idx ON matches (tournament_id, scheduled_at);
CREATE INDEX matches_status_idx     ON matches (match_status);
CREATE TRIGGER matches_updated_at BEFORE UPDATE ON matches
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- match_broadcasts: YouTube live broadcast lifecycle (kept separate from
-- replay metadata).
-- ---------------------------------------------------------------------
CREATE TABLE match_broadcasts (
  id                    SERIAL PRIMARY KEY,
  match_id              INTEGER     NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  youtube_broadcast_id  VARCHAR(64) NOT NULL UNIQUE,
  youtube_stream_id     VARCHAR(64),
  youtube_video_id      VARCHAR(64),
  broadcast_status      VARCHAR(30),           -- YouTube lifeCycleStatus (created, ready, testing, live, complete, revoked)
  scheduled_start       TIMESTAMPTZ,
  actual_start          TIMESTAMPTZ,
  actual_end            TIMESTAMPTZ,
  is_primary            BOOLEAN     NOT NULL DEFAULT TRUE,
  last_checked_at       TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX match_broadcasts_match_idx  ON match_broadcasts (match_id);
CREATE INDEX match_broadcasts_status_idx ON match_broadcasts (broadcast_status);
-- At most one primary broadcast per match.
CREATE UNIQUE INDEX match_broadcasts_primary_uq ON match_broadcasts (match_id) WHERE is_primary;
CREATE TRIGGER match_broadcasts_updated_at BEFORE UPDATE ON match_broadcasts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- match_videos: replay / highlights / interviews.
-- match_id is NULL for discovered videos that are not yet mapped
-- (the "unmatched" queue).
-- ---------------------------------------------------------------------
CREATE TABLE match_videos (
  id                     SERIAL PRIMARY KEY,
  match_id               INTEGER      REFERENCES matches (id) ON DELETE SET NULL,
  tournament_id          INTEGER      REFERENCES tournaments (id) ON DELETE SET NULL,
  youtube_video_id       VARCHAR(64)  NOT NULL UNIQUE,
  video_type             VARCHAR(20)  NOT NULL DEFAULT 'full_replay'
                         CHECK (video_type IN ('full_replay', 'highlights', 'interview', 'other')),
  title                  VARCHAR(255),
  description            TEXT,
  thumbnail_url          VARCHAR(500),
  duration_seconds       INTEGER,
  privacy_status         VARCHAR(20),          -- public, unlisted, private
  embeddable             BOOLEAN,
  upload_status          VARCHAR(20),          -- uploaded, processed, failed, rejected, deleted
  processing_status      VARCHAR(20),          -- processing, succeeded, failed, terminated
  live_broadcast_content VARCHAR(20),          -- live, upcoming, none
  is_published           BOOLEAN      NOT NULL DEFAULT FALSE,
  published_at           TIMESTAMPTZ,
  block_reason           TEXT,                 -- why it is not published (shown to admin only)
  check_attempts         INTEGER      NOT NULL DEFAULT 0,
  last_checked_at        TIMESTAMPTZ,
  next_check_at          TIMESTAMPTZ,
  raw_snapshot           JSONB,
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX match_videos_match_idx     ON match_videos (match_id);
CREATE INDEX match_videos_unmatched_idx ON match_videos (tournament_id) WHERE match_id IS NULL;
CREATE INDEX match_videos_next_check_idx ON match_videos (next_check_at) WHERE is_published = FALSE;
CREATE TRIGGER match_videos_updated_at BEFORE UPDATE ON match_videos
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- match_scorecards
-- ---------------------------------------------------------------------
CREATE TABLE match_scorecards (
  id                 SERIAL PRIMARY KEY,
  match_id           INTEGER      NOT NULL UNIQUE REFERENCES matches (id) ON DELETE CASCADE,
  provider           VARCHAR(60),
  external_match_id  VARCHAR(120),
  scorecard_url      VARCHAR(500),
  result_text        VARCHAR(255),
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE TRIGGER match_scorecards_updated_at BEFORE UPDATE ON match_scorecards
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- youtube_sync_logs
-- ---------------------------------------------------------------------
CREATE TABLE youtube_sync_logs (
  id             BIGSERIAL PRIMARY KEY,
  tournament_id  INTEGER     REFERENCES tournaments (id) ON DELETE SET NULL,
  sync_type      VARCHAR(40) NOT NULL,          -- broadcast_poll, playlist_scan, archive_check, notification, manual
  status         VARCHAR(20) NOT NULL CHECK (status IN ('started', 'success', 'partial', 'failed')),
  message        TEXT,
  videos_found   INTEGER     NOT NULL DEFAULT 0,
  quota_used     INTEGER     NOT NULL DEFAULT 0,
  details        JSONB,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX youtube_sync_logs_created_idx ON youtube_sync_logs (created_at DESC);

-- ---------------------------------------------------------------------
-- oauth_credentials: backend-only. Refresh token stored encrypted.
-- ---------------------------------------------------------------------
CREATE TABLE oauth_credentials (
  id                       SERIAL PRIMARY KEY,
  provider                 VARCHAR(30)  NOT NULL DEFAULT 'google',
  youtube_channel_id       VARCHAR(64)  NOT NULL UNIQUE,
  youtube_channel_title    VARCHAR(255),
  account_email            VARCHAR(190),
  refresh_token_encrypted  TEXT         NOT NULL,
  scopes                   TEXT[]       NOT NULL DEFAULT '{}',
  access_token_expires_at  TIMESTAMPTZ,
  status                   VARCHAR(20)  NOT NULL DEFAULT 'active'
                           CHECK (status IN ('active', 'revoked', 'expired', 'error')),
  last_error               TEXT,
  connected_by             INTEGER      REFERENCES users (id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE TRIGGER oauth_credentials_updated_at BEFORE UPDATE ON oauth_credentials
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- audit_logs: manual mappings, association changes, unpublish, retries,
-- and all admin create/update/delete actions.
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
  id           BIGSERIAL PRIMARY KEY,
  user_id      INTEGER     REFERENCES users (id) ON DELETE SET NULL,
  action       VARCHAR(60) NOT NULL,
  entity_type  VARCHAR(40) NOT NULL,
  entity_id    INTEGER,
  old_values   JSONB,
  new_values   JSONB,
  ip_address   VARCHAR(64),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX audit_logs_entity_idx  ON audit_logs (entity_type, entity_id);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
