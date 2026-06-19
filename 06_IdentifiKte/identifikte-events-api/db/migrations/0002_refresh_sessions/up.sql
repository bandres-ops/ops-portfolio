CREATE TABLE IF NOT EXISTS auth_refresh_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id UUID NOT NULL,
  jti UUID NOT NULL UNIQUE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_ip VARCHAR(45),
  created_user_agent TEXT,
  last_used_at TIMESTAMPTZ,
  last_ip VARCHAR(45),
  last_user_agent TEXT,
  revoked_at TIMESTAMPTZ,
  revoked_reason VARCHAR(64),
  replaced_by_jti UUID,
  CONSTRAINT auth_refresh_sessions_reason_check CHECK (
    revoked_reason IS NULL
    OR revoked_reason IN ('logout', 'rotated', 'reuse_detected', 'expired', 'manual_revocation')
  )
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_user_id ON auth_refresh_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_family_id ON auth_refresh_sessions(family_id);
CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_active ON auth_refresh_sessions(user_id, revoked_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_token_hash ON auth_refresh_sessions(token_hash);
