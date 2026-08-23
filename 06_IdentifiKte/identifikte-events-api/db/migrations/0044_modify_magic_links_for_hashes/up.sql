TRUNCATE magic_link_tokens;

ALTER TABLE magic_link_tokens
  DROP COLUMN jti,
  ADD COLUMN token_hash VARCHAR(64) PRIMARY KEY,
  ADD COLUMN attendee_id UUID NOT NULL REFERENCES attendees(id) ON DELETE CASCADE;
