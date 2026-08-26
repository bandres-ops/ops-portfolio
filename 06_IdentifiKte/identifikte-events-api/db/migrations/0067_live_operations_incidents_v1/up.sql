CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE RESTRICT,
  type VARCHAR(30) NOT NULL CHECK (type IN ('MEDICAL', 'SECURITY', 'LOGISTICS', 'LOST_PERSON', 'VEHICLE', 'INFRASTRUCTURE', 'OTHER')),
  severity VARCHAR(20) NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  title VARCHAR(120) NOT NULL,
  description VARCHAR(2000) NOT NULL DEFAULT '',
  idempotency_key VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED')),
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  assigned_staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  resolution_notes VARCHAR(2000),
  cancel_reason VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT incidents_coordinates_pair CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)),
  CONSTRAINT incidents_latitude_range CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT incidents_longitude_range CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE INDEX IF NOT EXISTS idx_incidents_org_event_status
  ON incidents(organization_id, event_id, status, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_event_severity
  ON incidents(event_id, severity, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_assigned_staff
  ON incidents(organization_id, assigned_staff_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS ux_incidents_idempotency
  ON incidents(organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

ALTER TABLE incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS incidents_tenant_isolation ON incidents;
CREATE POLICY incidents_tenant_isolation ON incidents
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
