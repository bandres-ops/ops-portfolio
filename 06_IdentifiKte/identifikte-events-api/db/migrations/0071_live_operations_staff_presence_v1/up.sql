CREATE TABLE IF NOT EXISTS staff_presence_state (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  state VARCHAR(20) NOT NULL DEFAULT 'NEVER_SEEN',
  last_signal_at TIMESTAMPTZ,
  online_since TIMESTAMPTZ,
  offline_since TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, staff_id),
  CONSTRAINT staff_presence_state_check CHECK (state IN ('ONLINE', 'OFFLINE', 'NEVER_SEEN'))
);

CREATE INDEX IF NOT EXISTS idx_staff_presence_state_reconciliation
  ON staff_presence_state(organization_id, event_id, state, last_signal_at);

ALTER TABLE staff_presence_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_presence_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS staff_presence_state_tenant_isolation ON staff_presence_state;
CREATE POLICY staff_presence_state_tenant_isolation ON staff_presence_state
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
