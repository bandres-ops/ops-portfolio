-- Rollback data
UPDATE plans SET name = 'Starter' WHERE name = 'Standard';

-- Drop new columns
ALTER TABLE plans
  DROP COLUMN IF EXISTS plan_code,
  DROP COLUMN IF EXISTS billing_mode,
  DROP COLUMN IF EXISTS monthly_price,
  DROP COLUMN IF EXISTS annual_price,
  DROP COLUMN IF EXISTS event_price,
  DROP COLUMN IF EXISTS allows_free_events,
  DROP COLUMN IF EXISTS is_legacy;

-- Drop event_entitlements
DROP TABLE IF EXISTS event_entitlements;
