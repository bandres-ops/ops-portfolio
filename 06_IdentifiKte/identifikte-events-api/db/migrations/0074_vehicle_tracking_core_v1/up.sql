CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  type VARCHAR(20) NOT NULL,
  identifier VARCHAR(80),
  identifier_normalized VARCHAR(80),
  responsible_staff_id UUID REFERENCES staff(id) ON DELETE RESTRICT,
  route_id UUID REFERENCES routes(id) ON DELETE RESTRICT,
  tracker_mode VARCHAR(20) NOT NULL DEFAULT 'NONE',
  tracker_staff_id UUID REFERENCES staff(id) ON DELETE RESTRICT,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT vehicles_type_check CHECK (type IN ('BUS','VAN','CAR','MOTORCYCLE','AMBULANCE','TRUCK','SUPPORT','OTHER')),
  CONSTRAINT vehicles_tracker_mode_check CHECK (tracker_mode IN ('NONE','STAFF_PHONE')),
  CONSTRAINT vehicles_status_check CHECK (status IN ('ACTIVE','INACTIVE','OUT_OF_SERVICE')),
  CONSTRAINT vehicles_name_check CHECK (length(trim(name)) > 0),
  CONSTRAINT vehicles_tracker_required CHECK ((tracker_mode = 'NONE' AND tracker_staff_id IS NULL) OR (tracker_mode = 'STAFF_PHONE' AND tracker_staff_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicles_event_identifier ON vehicles(event_id, identifier_normalized) WHERE identifier_normalized IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicles_event_tracker_staff ON vehicles(event_id, tracker_staff_id) WHERE tracker_mode = 'STAFF_PHONE' AND tracker_staff_id IS NOT NULL AND status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_vehicles_event_status ON vehicles(organization_id, event_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_vehicles_event_route ON vehicles(organization_id, event_id, route_id);

ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicles_tenant_isolation ON vehicles;
CREATE POLICY vehicles_tenant_isolation ON vehicles
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
