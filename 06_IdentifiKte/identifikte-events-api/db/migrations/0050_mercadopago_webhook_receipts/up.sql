CREATE TABLE IF NOT EXISTS provider_webhook_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(40) NOT NULL,
    provider_event_id VARCHAR(255) NOT NULL,
    provider_payment_id VARCHAR(255),
    request_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(120) NOT NULL DEFAULT 'unknown',
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    processing_status VARCHAR(20) NOT NULL DEFAULT 'processing',
    attempts INTEGER NOT NULL DEFAULT 1,
    last_error TEXT,
    payload_hash CHAR(64) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT provider_webhook_receipts_status_check CHECK (
      processing_status IN ('processing', 'processed', 'ignored', 'failed')
    ),
    CONSTRAINT provider_webhook_receipts_attempts_check CHECK (attempts > 0),
    CONSTRAINT provider_webhook_receipts_request_unique UNIQUE (provider, request_id),
    CONSTRAINT provider_webhook_receipts_payload_unique UNIQUE (provider, provider_event_id, payload_hash)
);

CREATE INDEX IF NOT EXISTS idx_provider_webhook_receipts_status
  ON provider_webhook_receipts(provider, processing_status, updated_at);
CREATE INDEX IF NOT EXISTS idx_provider_webhook_receipts_payment
  ON provider_webhook_receipts(provider, provider_payment_id, received_at DESC);
