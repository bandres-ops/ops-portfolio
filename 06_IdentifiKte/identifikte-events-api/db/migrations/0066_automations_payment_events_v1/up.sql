CREATE TABLE IF NOT EXISTS automation_payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES registrations_base(id) ON DELETE CASCADE,
  payment_id TEXT NOT NULL,
  transition_type VARCHAR(20) NOT NULL CHECK (transition_type IN ('REFUND', 'CHARGEBACK')),
  occurrence_key VARCHAR(500) NOT NULL,
  amount NUMERIC(12, 2),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  processing_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, occurrence_key)
);

CREATE INDEX IF NOT EXISTS idx_automation_payment_events_pending
  ON automation_payment_events(organization_id, processed_at, processing_at, occurred_at);

ALTER TABLE automation_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_payment_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS automation_payment_events_tenant_isolation ON automation_payment_events;
CREATE POLICY automation_payment_events_tenant_isolation ON automation_payment_events
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
