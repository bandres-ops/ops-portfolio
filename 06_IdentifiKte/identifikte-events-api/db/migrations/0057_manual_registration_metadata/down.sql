DROP INDEX IF EXISTS idx_registrations_manual_source;
ALTER TABLE registrations_base
  DROP CONSTRAINT IF EXISTS registrations_registration_source_check,
  DROP CONSTRAINT IF EXISTS registrations_payment_method_check,
  DROP COLUMN IF EXISTS registration_source,
  DROP COLUMN IF EXISTS payment_method,
  DROP COLUMN IF EXISTS manual_reason,
  DROP COLUMN IF EXISTS manual_created_by,
  DROP COLUMN IF EXISTS manual_created_at;
