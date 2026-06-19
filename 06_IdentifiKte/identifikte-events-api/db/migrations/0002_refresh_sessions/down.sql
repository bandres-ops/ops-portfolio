ALTER TABLE users
  DROP COLUMN IF EXISTS token_version;

DROP TABLE IF EXISTS auth_refresh_sessions;
