CREATE TABLE IF NOT EXISTS route_staff_assignments (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (route_id, staff_id),
  CONSTRAINT route_staff_assignment_event_unique UNIQUE (organization_id, event_id, route_id, staff_id)
);

CREATE INDEX IF NOT EXISTS idx_route_staff_assignments_event ON route_staff_assignments(organization_id, event_id, route_id);

ALTER TABLE route_staff_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE route_staff_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS route_staff_assignments_tenant_isolation ON route_staff_assignments;
CREATE POLICY route_staff_assignments_tenant_isolation ON route_staff_assignments
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
