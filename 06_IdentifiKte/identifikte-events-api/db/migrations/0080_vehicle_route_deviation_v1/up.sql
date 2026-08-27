ALTER TABLE vehicle_route_alert_rules
  ADD COLUMN IF NOT EXISTS config JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE vehicle_route_alert_rules
  DROP CONSTRAINT IF EXISTS vehicle_route_alert_rules_type_check;

ALTER TABLE vehicle_route_alert_rules
  ADD CONSTRAINT vehicle_route_alert_rules_type_check CHECK (type IN ('VEHICLE_OFFLINE', 'VEHICLE_STOPPED', 'ROUTE_DEVIATION'));

CREATE TABLE IF NOT EXISTS vehicle_route_deviation_state (
  vehicle_id UUID PRIMARY KEY REFERENCES vehicles(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
  state VARCHAR(24) NOT NULL DEFAULT 'ON_ROUTE',
  candidate_since TIMESTAMPTZ,
  deviated_since TIMESTAMPTZ,
  max_distance_meters DOUBLE PRECISION,
  last_distance_meters DOUBLE PRECISION,
  last_position_at TIMESTAMPTZ,
  occurrence_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vehicle_route_deviation_state_check CHECK (state IN ('ON_ROUTE', 'DEVIATION_CANDIDATE', 'DEVIATED')),
  UNIQUE (organization_id, event_id, vehicle_id, route_id)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_route_deviation_event_state
  ON vehicle_route_deviation_state(organization_id, event_id, state, updated_at DESC);

ALTER TABLE vehicle_route_deviation_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_route_deviation_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicle_route_deviation_state_tenant_isolation ON vehicle_route_deviation_state;
CREATE POLICY vehicle_route_deviation_state_tenant_isolation ON vehicle_route_deviation_state
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
