CREATE TABLE IF NOT EXISTS routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(2000),
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  geometry JSONB,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT routes_status_check CHECK (status IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED'))
);

CREATE TABLE IF NOT EXISTS route_checkpoints (
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  checkpoint_id TEXT NOT NULL,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  PRIMARY KEY (route_id, checkpoint_id),
  UNIQUE (route_id, sequence)
);

CREATE INDEX IF NOT EXISTS idx_routes_org_event_status ON routes(organization_id, event_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_route_checkpoints_route_sequence ON route_checkpoints(route_id, sequence);

ALTER TABLE routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE routes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS routes_tenant_isolation ON routes;
CREATE POLICY routes_tenant_isolation ON routes
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
ALTER TABLE route_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE route_checkpoints FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS route_checkpoints_tenant_isolation ON route_checkpoints;
CREATE POLICY route_checkpoints_tenant_isolation ON route_checkpoints
  USING (EXISTS (SELECT 1 FROM routes r WHERE r.id = route_id AND r.organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid) OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (EXISTS (SELECT 1 FROM routes r WHERE r.id = route_id AND r.organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid) OR current_setting('app.is_superadmin', TRUE) = '1');
