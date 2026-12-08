-- =====================================================================
-- Phase 5: quota tracking, alerts, audit log filtering
-- =====================================================================

-- YouTube Data API units used per day. YouTube resets the quota at midnight
-- Pacific time, so `day` is the Pacific calendar date of the call.
CREATE TABLE youtube_quota_usage (
  day        DATE        NOT NULL,
  resource   VARCHAR(40) NOT NULL,        -- videos, playlistItems, liveBroadcasts, channels ...
  calls      INTEGER     NOT NULL DEFAULT 0,
  units      INTEGER     NOT NULL DEFAULT 0,
  errors     INTEGER     NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (day, resource)
);

-- Admin alerts. One OPEN alert per alert_key: raising it again only bumps
-- last_seen_at / occurrences, so a failing job does not flood the list.
CREATE TABLE alerts (
  id               BIGSERIAL PRIMARY KEY,
  alert_key        VARCHAR(120) NOT NULL,
  severity         VARCHAR(10)  NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  category         VARCHAR(30)  NOT NULL,   -- youtube, quota, job, replay, live, system
  title            VARCHAR(200) NOT NULL,
  message          TEXT,
  entity_type      VARCHAR(40),
  entity_id        INTEGER,
  occurrences      INTEGER      NOT NULL DEFAULT 1,
  first_seen_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_seen_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  acknowledged_at  TIMESTAMPTZ,
  acknowledged_by  INTEGER      REFERENCES users (id) ON DELETE SET NULL,
  resolved_at      TIMESTAMPTZ,
  resolved_by      INTEGER      REFERENCES users (id) ON DELETE SET NULL,  -- NULL = resolved automatically
  notified_at      TIMESTAMPTZ
);
CREATE UNIQUE INDEX alerts_open_key_uq ON alerts (alert_key) WHERE resolved_at IS NULL;
CREATE INDEX alerts_open_idx ON alerts (severity, last_seen_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX alerts_recent_idx ON alerts (last_seen_at DESC);

-- Audit log screen filters.
CREATE INDEX audit_logs_user_idx   ON audit_logs (user_id, created_at DESC);
CREATE INDEX audit_logs_action_idx ON audit_logs (action, created_at DESC);
