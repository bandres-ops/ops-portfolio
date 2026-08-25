DROP INDEX IF EXISTS idx_export_jobs_claimable;
DROP INDEX IF EXISTS ux_export_jobs_org_idempotency;
DROP INDEX IF EXISTS ux_email_jobs_org_idempotency;
ALTER TABLE email_jobs DROP COLUMN IF EXISTS idempotency_key;
ALTER TABLE export_jobs DROP COLUMN IF EXISTS attempts, DROP COLUMN IF EXISTS max_attempts, DROP COLUMN IF EXISTS available_at, DROP COLUMN IF EXISTS locked_at, DROP COLUMN IF EXISTS locked_by, DROP COLUMN IF EXISTS idempotency_key;
