DROP INDEX IF EXISTS idx_webhook_deliveries_history;
ALTER TABLE webhook_deliveries DROP COLUMN IF EXISTS manual_retry_requested;
ALTER TABLE webhook_endpoints DROP COLUMN IF EXISTS secret_rotated_at, DROP COLUMN IF EXISTS secret_version;
