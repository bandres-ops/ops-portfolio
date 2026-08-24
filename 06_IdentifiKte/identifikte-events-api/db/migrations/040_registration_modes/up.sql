-- Add registration_mode to events_base
ALTER TABLE events_base
  ADD COLUMN IF NOT EXISTS registration_mode VARCHAR(20) DEFAULT 'custom';

-- Ensure all existing events use custom (to preserve backward compatibility)
UPDATE events_base SET registration_mode = 'custom' WHERE registration_mode IS NULL;

-- Make registration_mode not null
ALTER TABLE events_base ALTER COLUMN registration_mode SET NOT NULL;

-- Update events view to include registration_mode
CREATE OR REPLACE VIEW events AS
SELECT * FROM events_base WHERE deleted_at IS NULL;
