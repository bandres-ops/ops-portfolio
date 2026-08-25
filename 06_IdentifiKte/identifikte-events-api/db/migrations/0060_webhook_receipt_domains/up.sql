ALTER TABLE provider_webhook_receipts
  ADD COLUMN IF NOT EXISTS domain VARCHAR(80) NOT NULL DEFAULT 'ticket_sales';

ALTER TABLE provider_webhook_receipts
  DROP CONSTRAINT IF EXISTS provider_webhook_receipts_request_unique,
  DROP CONSTRAINT IF EXISTS provider_webhook_receipts_payload_unique;

ALTER TABLE provider_webhook_receipts
  ADD CONSTRAINT provider_webhook_receipts_request_unique
    UNIQUE (provider, domain, request_id),
  ADD CONSTRAINT provider_webhook_receipts_payload_unique
    UNIQUE (provider, domain, provider_event_id, payload_hash);

CREATE INDEX IF NOT EXISTS idx_provider_webhook_receipts_domain_status
  ON provider_webhook_receipts(provider, domain, processing_status, updated_at);
