-- Update the unique constraint on (event_id, email) to be a partial index
-- so deleted registrations do not prevent users from registering again.
ALTER TABLE registrations_base DROP CONSTRAINT IF EXISTS registrations_event_id_email_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_registration
ON registrations_base (event_id, email)
WHERE deleted_at IS NULL;
