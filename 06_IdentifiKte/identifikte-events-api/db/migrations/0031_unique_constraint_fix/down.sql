DROP INDEX IF EXISTS idx_unique_active_registration;

-- Recreate the original constraint
ALTER TABLE registrations_base ADD CONSTRAINT registrations_event_id_email_key UNIQUE (event_id, email);
