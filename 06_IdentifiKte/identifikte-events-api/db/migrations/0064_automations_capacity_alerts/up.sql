CREATE TABLE IF NOT EXISTS automation_capacity_rule_state (
  automation_rule_id UUID PRIMARY KEY REFERENCES automation_rules(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  last_usage NUMERIC(12, 4) NOT NULL DEFAULT 0,
  last_remaining INTEGER NOT NULL DEFAULT 0,
  initialized_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_automation_capacity_state_event
  ON automation_capacity_rule_state(organization_id, event_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS internal_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  automation_execution_id UUID REFERENCES automation_executions(id) ON DELETE SET NULL,
  idempotency_key VARCHAR(500) NOT NULL,
  source_type VARCHAR(80) NOT NULL,
  source_id VARCHAR(255) NOT NULL,
  audience VARCHAR(40) NOT NULL DEFAULT 'organization',
  severity VARCHAR(20) NOT NULL DEFAULT 'INFO',
  title VARCHAR(255) NOT NULL,
  message VARCHAR(1000) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  CONSTRAINT internal_alerts_status_check CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
  CONSTRAINT internal_alerts_severity_check CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
  CONSTRAINT internal_alerts_audience_check CHECK (audience IN ('organization', 'admins')),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_internal_alerts_org_event_created
  ON internal_alerts(organization_id, event_id, created_at DESC);

ALTER TABLE automation_capacity_rule_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_capacity_rule_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS automation_capacity_rule_state_tenant_isolation ON automation_capacity_rule_state;
CREATE POLICY automation_capacity_rule_state_tenant_isolation ON automation_capacity_rule_state
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE internal_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE internal_alerts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS internal_alerts_tenant_isolation ON internal_alerts;
CREATE POLICY internal_alerts_tenant_isolation ON internal_alerts
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
