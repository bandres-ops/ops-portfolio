DROP INDEX IF EXISTS idx_provider_webhook_receipts_domain_status;

ALTER TABLE provider_webhook_receipts
  DROP CONSTRAINT IF EXISTS provider_webhook_receipts_request_unique,
  DROP CONSTRAINT IF EXISTS provider_webhook_receipts_payload_unique;

ALTER TABLE provider_webhook_receipts
  ADD CONSTRAINT provider_webhook_receipts_request_unique
    UNIQUE (provider, request_id),
  ADD CONSTRAINT provider_webhook_receipts_payload_unique
    UNIQUE (provider, provider_event_id, payload_hash);

ALTER TABLE provider_webhook_receipts
  DROP COLUMN IF EXISTS domain;
