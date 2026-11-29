CREATE TABLE pending_operation_assignments (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  source_type VARCHAR(40) NOT NULL,
  source_id UUID NOT NULL,
  assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
  priority VARCHAR(16) NOT NULL CHECK (priority IN ('low','normal','high','urgent')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id,source_type,source_id)
);
CREATE TABLE pending_operation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  source_type VARCHAR(40) NOT NULL,
  source_id UUID NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  before_data JSONB NOT NULL,
  after_data JSONB NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX pending_operation_history_source ON pending_operation_history(organization_id,source_type,source_id,occurred_at DESC);
ALTER TABLE pending_operation_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pending_operation_assignments FORCE ROW LEVEL SECURITY;
CREATE POLICY pending_operation_assignments_tenant ON pending_operation_assignments
 USING (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
ALTER TABLE pending_operation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE pending_operation_history FORCE ROW LEVEL SECURITY;
CREATE POLICY pending_operation_history_tenant ON pending_operation_history
 USING (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
