CREATE TABLE IF NOT EXISTS vehicle_tracking_state (
  vehicle_id UUID PRIMARY KEY REFERENCES vehicles(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  tracker_staff_id UUID REFERENCES staff(id) ON DELETE RESTRICT,
  tracking_status VARCHAR(20) NOT NULL DEFAULT 'READY' CHECK (tracking_status IN ('NOT_CONFIGURED','READY','LIVE','OFFLINE')),
  movement_status VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN' CHECK (movement_status IN ('UNKNOWN','MOVING','STOPPED')),
  last_location_at TIMESTAMPTZ,
  anchor_lat DOUBLE PRECISION,
  anchor_lng DOUBLE PRECISION,
  movement_since TIMESTAMPTZ,
  active_stop_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicle_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  center_lat DOUBLE PRECISION NOT NULL CHECK (center_lat BETWEEN -90 AND 90),
  center_lng DOUBLE PRECISION NOT NULL CHECK (center_lng BETWEEN -180 AND 180),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vehicle_stop_range CHECK (ended_at IS NULL OR ended_at > started_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicle_stops_active ON vehicle_stops(vehicle_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_vehicle_stops_event_vehicle ON vehicle_stops(organization_id, event_id, vehicle_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_vehicle_tracking_state_reconcile ON vehicle_tracking_state(organization_id, event_id, tracking_status, last_location_at);

ALTER TABLE vehicle_tracking_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_tracking_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicle_tracking_state_tenant_isolation ON vehicle_tracking_state;
CREATE POLICY vehicle_tracking_state_tenant_isolation ON vehicle_tracking_state
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
ALTER TABLE vehicle_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_stops FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicle_stops_tenant_isolation ON vehicle_stops;
CREATE POLICY vehicle_stops_tenant_isolation ON vehicle_stops
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
