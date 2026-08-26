CREATE TABLE IF NOT EXISTS checkpoint_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  checkpoint_id TEXT NOT NULL,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  entered_at TIMESTAMPTZ NOT NULL,
  exited_at TIMESTAMPTZ,
  source VARCHAR(40) NOT NULL DEFAULT 'staff_location',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_checkpoint_visits_active
  ON checkpoint_visits(staff_id, event_id, checkpoint_id) WHERE exited_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_checkpoint_visits_event_entered
  ON checkpoint_visits(organization_id, event_id, entered_at DESC);

CREATE TABLE IF NOT EXISTS operational_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  type VARCHAR(80) NOT NULL,
  actor_staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  checkpoint_id TEXT,
  source_entity_id UUID,
  occurrence_key VARCHAR(500) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, occurrence_key)
);
CREATE INDEX IF NOT EXISTS idx_operational_events_event_occurred
  ON operational_events(organization_id, event_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS staff_tracking_state (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  last_location_at TIMESTAMPTZ NOT NULL,
  tracking_active BOOLEAN NOT NULL DEFAULT TRUE,
  lost_at TIMESTAMPTZ,
  restored_at TIMESTAMPTZ,
  loss_occurrence_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, staff_id)
);
CREATE INDEX IF NOT EXISTS idx_staff_tracking_state_stale
  ON staff_tracking_state(organization_id, event_id, tracking_active, last_location_at);

CREATE UNIQUE INDEX IF NOT EXISTS ux_automation_rules_active_gps_lost
  ON automation_rules(organization_id, event_id, trigger_type)
  WHERE enabled = TRUE AND deleted_at IS NULL AND trigger_type = 'STAFF_GPS_LOST';

ALTER TABLE checkpoint_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE checkpoint_visits FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS checkpoint_visits_tenant_isolation ON checkpoint_visits;
CREATE POLICY checkpoint_visits_tenant_isolation ON checkpoint_visits
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
ALTER TABLE operational_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS operational_events_tenant_isolation ON operational_events;
CREATE POLICY operational_events_tenant_isolation ON operational_events
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
ALTER TABLE staff_tracking_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_tracking_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS staff_tracking_state_tenant_isolation ON staff_tracking_state;
CREATE POLICY staff_tracking_state_tenant_isolation ON staff_tracking_state
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
