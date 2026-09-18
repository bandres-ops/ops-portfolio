ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_change_cancel_token_hash VARCHAR(255),
  ADD COLUMN IF NOT EXISTS email_change_cancel_expires_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS email_change_requested_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_users_email_change_cancel_token_hash
  ON users (email_change_cancel_token_hash)
  WHERE email_change_cancel_token_hash IS NOT NULL;
