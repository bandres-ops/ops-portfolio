CREATE TABLE IF NOT EXISTS system_operational_states (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  system_type VARCHAR(80) NOT NULL,
  state VARCHAR(20) NOT NULL DEFAULT 'HEALTHY',
  occurrence_id UUID,
  degraded_since TIMESTAMPTZ,
  recovered_at TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, event_id, system_type),
  CONSTRAINT system_operational_state_check CHECK (state IN ('HEALTHY', 'DEGRADED'))
);

CREATE INDEX IF NOT EXISTS idx_system_operational_states_reconcile
  ON system_operational_states(organization_id, state, last_checked_at);

ALTER TABLE system_operational_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_operational_states FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS system_operational_states_tenant_isolation ON system_operational_states;
CREATE POLICY system_operational_states_tenant_isolation ON system_operational_states
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
