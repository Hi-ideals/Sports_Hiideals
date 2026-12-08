-- =====================================================================
-- Phase 2: YouTube integration
-- =====================================================================

-- One-time OAuth "state" values (CSRF protection for the OAuth callback).
CREATE TABLE oauth_states (
  state       VARCHAR(100) PRIMARY KEY,
  user_id     INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ  NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX oauth_states_expires_idx ON oauth_states (expires_at);

-- How a broadcast / video got linked to its match.
--   manual     = admin/operator entered the ID
--   verified   = admin entered the ID and it was confirmed on the connected channel
--   discovered = found automatically by the sync worker (Phase 4)
ALTER TABLE match_broadcasts
  ADD COLUMN title          VARCHAR(255),
  ADD COLUMN privacy_status VARCHAR(20),
  ADD COLUMN source         VARCHAR(20) NOT NULL DEFAULT 'manual'
             CHECK (source IN ('manual', 'verified', 'discovered')),
  ADD COLUMN linked_by      INTEGER REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE match_videos
  ADD COLUMN source     VARCHAR(20) NOT NULL DEFAULT 'manual'
             CHECK (source IN ('manual', 'verified', 'discovered')),
  ADD COLUMN linked_by  INTEGER REFERENCES users (id) ON DELETE SET NULL;
