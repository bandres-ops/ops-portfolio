ALTER TABLE webhook_endpoints
  ADD COLUMN IF NOT EXISTS secret_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS secret_rotated_at TIMESTAMPTZ;

ALTER TABLE webhook_deliveries
  ADD COLUMN IF NOT EXISTS manual_retry_requested BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_history
  ON webhook_deliveries (organization_id, webhook_endpoint_id, created_at DESC);
