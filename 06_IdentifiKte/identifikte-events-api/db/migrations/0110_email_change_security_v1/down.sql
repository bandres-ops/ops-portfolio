DROP INDEX IF EXISTS idx_users_email_change_cancel_token_hash;

ALTER TABLE users
  DROP COLUMN IF EXISTS email_change_requested_at,
  DROP COLUMN IF EXISTS email_change_cancel_expires_at,
  DROP COLUMN IF EXISTS email_change_cancel_token_hash;
