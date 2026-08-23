ALTER TABLE users
DROP COLUMN IF EXISTS email_verified_at,
DROP COLUMN IF EXISTS pending_email,
DROP COLUMN IF EXISTS email_verification_token_hash,
DROP COLUMN IF EXISTS email_verification_expires_at;
