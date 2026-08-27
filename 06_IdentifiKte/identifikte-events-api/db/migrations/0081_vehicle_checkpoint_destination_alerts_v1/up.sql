ALTER TABLE vehicle_route_alert_rules
  DROP CONSTRAINT IF EXISTS vehicle_route_alert_rules_type_check;

ALTER TABLE vehicle_route_alert_rules
  ADD CONSTRAINT vehicle_route_alert_rules_type_check CHECK (type IN (
    'VEHICLE_OFFLINE', 'VEHICLE_STOPPED', 'ROUTE_DEVIATION',
    'VEHICLE_CHECKPOINT_REACHED', 'VEHICLE_DESTINATION_REACHED'
  ));

ALTER TABLE vehicle_route_alert_rules
  DROP CONSTRAINT IF EXISTS vehicle_route_alert_rules_threshold_check;
ALTER TABLE vehicle_route_alert_rules
  ADD CONSTRAINT vehicle_route_alert_rules_threshold_check CHECK (threshold_seconds IN (0, 300, 600, 900, 1800, 3600));

CREATE TABLE IF NOT EXISTS vehicle_checkpoint_states (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
  checkpoint_id TEXT NOT NULL,
  is_inside BOOLEAN NOT NULL DEFAULT FALSE,
  last_visit_id UUID,
  last_transition_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (vehicle_id, route_id, checkpoint_id)
);

CREATE TABLE IF NOT EXISTS vehicle_checkpoint_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
  checkpoint_id TEXT NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (vehicle_id, route_id, checkpoint_id, captured_at)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_checkpoint_visits_event_vehicle
  ON vehicle_checkpoint_visits(organization_id, event_id, vehicle_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_vehicle_checkpoint_states_event_vehicle
  ON vehicle_checkpoint_states(organization_id, event_id, vehicle_id, updated_at DESC);

ALTER TABLE vehicle_checkpoint_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_checkpoint_states FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicle_checkpoint_states_tenant_isolation ON vehicle_checkpoint_states;
CREATE POLICY vehicle_checkpoint_states_tenant_isolation ON vehicle_checkpoint_states
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE vehicle_checkpoint_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_checkpoint_visits FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicle_checkpoint_visits_tenant_isolation ON vehicle_checkpoint_visits;
CREATE POLICY vehicle_checkpoint_visits_tenant_isolation ON vehicle_checkpoint_visits
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
