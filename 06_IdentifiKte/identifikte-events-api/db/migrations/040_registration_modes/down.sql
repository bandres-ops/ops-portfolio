-- Remove registration_mode from events_base
ALTER TABLE events_base DROP COLUMN IF EXISTS registration_mode;

-- Update events view
CREATE OR REPLACE VIEW events AS
SELECT * FROM events_base WHERE deleted_at IS NULL;
