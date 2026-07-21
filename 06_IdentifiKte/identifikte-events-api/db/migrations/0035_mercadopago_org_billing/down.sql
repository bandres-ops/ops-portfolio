ALTER TABLE billing_details
DROP COLUMN IF EXISTS mp_access_token,
DROP COLUMN IF EXISTS mp_refresh_token,
DROP COLUMN IF EXISTS mp_public_key,
DROP COLUMN IF EXISTS mp_user_id,
DROP COLUMN IF EXISTS mp_expires_at;
