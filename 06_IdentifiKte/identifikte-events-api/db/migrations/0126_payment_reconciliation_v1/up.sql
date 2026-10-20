CREATE TABLE IF NOT EXISTS payment_reconciliation_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES registrations_base(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 6,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_until TIMESTAMPTZ,
  lock_token UUID,
  last_checked_at TIMESTAMPTZ,
  last_error_code VARCHAR(80),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payment_reconciliation_state_unique UNIQUE (registration_id),
  CONSTRAINT payment_reconciliation_state_status_check CHECK (status IN ('queued','processing','retry','verified','discrepancy','exhausted')),
  CONSTRAINT payment_reconciliation_attempts_check CHECK (attempts >= 0 AND max_attempts BETWEEN 1 AND 12)
);

CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_due
  ON payment_reconciliation_state (next_attempt_at, updated_at)
  WHERE status IN ('queued','retry');

CREATE TABLE IF NOT EXISTS payment_provider_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES registrations_base(id) ON DELETE CASCADE,
  provider VARCHAR(24) NOT NULL DEFAULT 'mercadopago',
  provider_payment_id VARCHAR(255) NOT NULL,
  external_reference VARCHAR(255),
  provider_status VARCHAR(40),
  status_detail VARCHAR(100),
  amount NUMERIC(14,2),
  currency VARCHAR(10),
  processor_fee NUMERIC(14,2),
  net_received_amount NUMERIC(14,2),
  money_release_date TIMESTAMPTZ,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  discrepancies JSONB NOT NULL DEFAULT '[]'::jsonb,
  snapshot_hash CHAR(64) NOT NULL,
  CONSTRAINT payment_provider_snapshot_idempotency UNIQUE (organization_id, provider_payment_id, snapshot_hash)
);

CREATE INDEX IF NOT EXISTS idx_payment_provider_snapshot_registration
  ON payment_provider_snapshots (organization_id, registration_id, checked_at DESC);

ALTER TABLE payment_reconciliation_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_reconciliation_state FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_reconciliation_state_tenant_isolation ON payment_reconciliation_state
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE payment_provider_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_provider_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_provider_snapshots_tenant_isolation ON payment_provider_snapshots
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
