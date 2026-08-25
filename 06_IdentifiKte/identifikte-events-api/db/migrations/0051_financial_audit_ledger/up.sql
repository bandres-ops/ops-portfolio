CREATE TABLE IF NOT EXISTS financial_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  -- `events` is a soft-delete view; foreign keys must target the physical
  -- table and must retain links to historical (soft-deleted) events.
  event_id UUID REFERENCES events_base(id) ON DELETE SET NULL,
  registration_id UUID REFERENCES registrations_base(id) ON DELETE SET NULL,
  order_id UUID,
  provider VARCHAR(50) NOT NULL,
  provider_event_id VARCHAR(255),
  provider_payment_id VARCHAR(255),
  currency VARCHAR(10) NOT NULL,
  amount NUMERIC(14, 2) NOT NULL,
  platform_fee NUMERIC(14, 2) NOT NULL DEFAULT 0,
  processor_fee NUMERIC(14, 2),
  entry_type VARCHAR(40) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'observed',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  idempotency_key VARCHAR(255) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT financial_ledger_entry_type_check CHECK (
    entry_type IN (
      'checkout_created',
      'payment_approved',
      'platform_fee',
      'refund',
      'chargeback',
      'cancellation',
      'manual_payment_approval'
    )
  ),
  CONSTRAINT financial_ledger_status_check CHECK (
    status IN ('observed', 'posted', 'reversed', 'failed')
  ),
  CONSTRAINT financial_ledger_currency_check CHECK (length(trim(currency)) BETWEEN 3 AND 10),
  CONSTRAINT financial_ledger_idempotency_unique UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_financial_ledger_organization_time
  ON financial_ledger_entries (organization_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_event_time
  ON financial_ledger_entries (event_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_registration_time
  ON financial_ledger_entries (registration_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_provider_payment
  ON financial_ledger_entries (provider, provider_payment_id, occurred_at DESC);

ALTER TABLE financial_ledger_entries ENABLE ROW LEVEL SECURITY;

-- The migration runner wraps this file in a transaction. These guards also
-- make a retry safe if an operator previously created only these objects.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = current_schema()
      AND tablename = 'financial_ledger_entries'
      AND policyname = 'financial_ledger_tenant_isolation'
  ) THEN
    CREATE POLICY financial_ledger_tenant_isolation ON financial_ledger_entries
      USING (
        current_setting('app.is_superadmin', TRUE) = '1'
        OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
      )
      WITH CHECK (
        current_setting('app.is_superadmin', TRUE) = '1'
        OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
      );
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION prevent_financial_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'financial_ledger_entries is append-only';
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'financial_ledger_entries'::regclass
      AND tgname = 'financial_ledger_append_only'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER financial_ledger_append_only
      BEFORE UPDATE OR DELETE ON financial_ledger_entries
      FOR EACH ROW EXECUTE FUNCTION prevent_financial_ledger_mutation();
  END IF;
END
$$;
