DROP INDEX IF EXISTS idx_attendee_refresh_sessions_token_hash;
DROP INDEX IF EXISTS idx_attendee_refresh_sessions_active;
DROP INDEX IF EXISTS idx_attendee_refresh_sessions_family_id;
DROP INDEX IF EXISTS idx_attendee_refresh_sessions_attendee_id;

ALTER TABLE attendees DROP COLUMN IF EXISTS token_version;

DROP TABLE IF EXISTS attendee_refresh_sessions;

ALTER TABLE attendees DROP COLUMN IF EXISTS settings;
