CREATE TABLE IF NOT EXISTS incident_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  file_id UUID NOT NULL REFERENCES stored_files(id) ON DELETE RESTRICT,
  original_name VARCHAR(255) NOT NULL,
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT incident_evidence_name_check CHECK (length(trim(original_name)) > 0),
  CONSTRAINT incident_evidence_unique_file UNIQUE (incident_id, file_id)
);

CREATE INDEX IF NOT EXISTS idx_incident_evidence_incident ON incident_evidence(organization_id, event_id, incident_id, created_at DESC);

ALTER TABLE incident_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_evidence FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS incident_evidence_tenant_isolation ON incident_evidence;
CREATE POLICY incident_evidence_tenant_isolation ON incident_evidence
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
