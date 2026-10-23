CREATE TABLE IF NOT EXISTS ticket_checkout_preference_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES registrations_base(id) ON DELETE CASCADE,
  request_hash CHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'creating',
  attempt_count INTEGER NOT NULL DEFAULT 1,
  lease_until TIMESTAMPTZ,
  provider_preference_id VARCHAR(255),
  checkout_url TEXT,
  sandbox_checkout_url TEXT,
  last_error_code VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ticket_checkout_preference_registration_unique UNIQUE (registration_id),
  CONSTRAINT ticket_checkout_preference_status_check CHECK (status IN ('creating','created','unknown','failed')),
  CONSTRAINT ticket_checkout_preference_attempts_check CHECK (attempt_count > 0)
);

CREATE INDEX IF NOT EXISTS idx_ticket_checkout_preference_recovery
  ON ticket_checkout_preference_attempts (status, updated_at)
  WHERE status IN ('creating','unknown');

ALTER TABLE ticket_checkout_preference_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_checkout_preference_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY ticket_checkout_preference_tenant_isolation ON ticket_checkout_preference_attempts
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE TABLE IF NOT EXISTS payment_dispute_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events_base(id) ON DELETE SET NULL,
  registration_id UUID REFERENCES registrations_base(id) ON DELETE SET NULL,
  provider VARCHAR(32) NOT NULL DEFAULT 'mercadopago',
  provider_case_id VARCHAR(255) NOT NULL,
  provider_payment_id VARCHAR(255),
  case_type VARCHAR(32) NOT NULL,
  provider_status VARCHAR(80),
  normalized_status VARCHAR(40) NOT NULL DEFAULT 'unknown',
  amount NUMERIC(14,2),
  currency VARCHAR(10),
  resolution JSONB,
  provider_resource VARCHAR(80),
  source VARCHAR(32) NOT NULL,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  snapshot_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payment_dispute_case_identity_unique UNIQUE (organization_id, provider, provider_case_id),
  CONSTRAINT payment_dispute_case_type_check CHECK (case_type IN ('claim','chargeback')),
  CONSTRAINT payment_dispute_case_normalized_status_check CHECK (normalized_status IN ('open','under_review','seller_favorable','seller_unfavorable','closed','unknown')),
  CONSTRAINT payment_dispute_case_currency_check CHECK (currency IS NULL OR length(trim(currency)) BETWEEN 3 AND 10)
);

CREATE INDEX IF NOT EXISTS idx_payment_dispute_registration_time
  ON payment_dispute_cases (organization_id, registration_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_dispute_payment
  ON payment_dispute_cases (organization_id, provider_payment_id, updated_at DESC);

ALTER TABLE payment_dispute_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_dispute_cases FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_dispute_cases_tenant_isolation ON payment_dispute_cases
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE TABLE IF NOT EXISTS payment_dispute_case_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  case_id UUID NOT NULL REFERENCES payment_dispute_cases(id) ON DELETE CASCADE,
  provider_case_id VARCHAR(255) NOT NULL,
  snapshot JSONB NOT NULL,
  snapshot_hash CHAR(64) NOT NULL,
  source VARCHAR(32) NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payment_dispute_snapshot_unique UNIQUE (organization_id, provider_case_id, snapshot_hash)
);

ALTER TABLE payment_dispute_case_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_dispute_case_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_dispute_case_snapshots_tenant_isolation ON payment_dispute_case_snapshots
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE TABLE IF NOT EXISTS payment_provider_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events_base(id) ON DELETE SET NULL,
  registration_id UUID REFERENCES registrations_base(id) ON DELETE SET NULL,
  provider VARCHAR(32) NOT NULL DEFAULT 'mercadopago',
  provider_refund_id VARCHAR(255) NOT NULL,
  provider_payment_id VARCHAR(255) NOT NULL,
  amount NUMERIC(14,2),
  currency VARCHAR(10),
  provider_status VARCHAR(80),
  confirmation_status VARCHAR(24) NOT NULL DEFAULT 'unknown',
  source VARCHAR(32) NOT NULL,
  provider_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payment_provider_refund_unique UNIQUE (organization_id, provider, provider_refund_id),
  CONSTRAINT payment_provider_refund_confirmation_check CHECK (confirmation_status IN ('confirmed','unknown'))
);
CREATE INDEX IF NOT EXISTS idx_payment_provider_refund_registration
  ON payment_provider_refunds (organization_id, registration_id, observed_at DESC);
ALTER TABLE payment_provider_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_provider_refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_provider_refunds_tenant_isolation ON payment_provider_refunds
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE payment_provider_snapshots
  ADD COLUMN IF NOT EXISTS marketplace_fee_requested NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS marketplace_fee_confirmed NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS marketplace_fee_reversed NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS marketplace_fee_status VARCHAR(24);

ALTER TABLE payment_provider_snapshots
  DROP CONSTRAINT IF EXISTS payment_provider_snapshots_marketplace_fee_status_check;
ALTER TABLE payment_provider_snapshots
  ADD CONSTRAINT payment_provider_snapshots_marketplace_fee_status_check
  CHECK (marketplace_fee_status IS NULL OR marketplace_fee_status IN ('requested','confirmed','partially_reversed','reversed','unknown'));

ALTER TABLE financial_ledger_entries
  ADD COLUMN IF NOT EXISTS platform_fee_status VARCHAR(24);
ALTER TABLE financial_ledger_entries
  DROP CONSTRAINT IF EXISTS financial_ledger_platform_fee_status_check;
ALTER TABLE financial_ledger_entries
  ADD CONSTRAINT financial_ledger_platform_fee_status_check
  CHECK (platform_fee_status IS NULL OR platform_fee_status IN ('requested','confirmed','partially_reversed','reversed','unknown'));

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS provider_subscription_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS provider_checkout_url TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_provider_subscription_unique
  ON subscriptions (provider_subscription_id) WHERE provider_subscription_id IS NOT NULL;
