TRUNCATE magic_link_tokens;

ALTER TABLE magic_link_tokens
  DROP COLUMN token_hash,
  DROP COLUMN attendee_id,
  ADD COLUMN jti UUID PRIMARY KEY;
