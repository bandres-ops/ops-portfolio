CREATE TABLE IF NOT EXISTS operational_analytics_snapshots (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  snapshot_version INTEGER NOT NULL CHECK (snapshot_version > 0),
  metric_spec_version VARCHAR(32) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'FINALIZING',
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  window_start TIMESTAMPTZ NOT NULL,
  window_end TIMESTAMPTZ NOT NULL,
  event_timezone VARCHAR(80),
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  generated_by_type VARCHAR(32) NOT NULL DEFAULT 'INTERNAL',
  generated_by_id UUID,
  source_cutoff_at TIMESTAMPTZ NOT NULL,
  quality_status VARCHAR(24),
  coverage_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  supersedes_snapshot_id UUID REFERENCES operational_analytics_snapshots(id) ON DELETE RESTRICT,
  superseded_at TIMESTAMPTZ,
  error_code VARCHAR(80),
  error_message VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT operational_analytics_snapshot_status_check CHECK (status IN ('FINALIZING', 'FINALIZED', 'FINALIZATION_FAILED')),
  CONSTRAINT operational_analytics_snapshot_version_unique UNIQUE (event_id, snapshot_version)
);

CREATE UNIQUE INDEX IF NOT EXISTS operational_analytics_current_snapshot_unique
  ON operational_analytics_snapshots (event_id)
  WHERE is_current = TRUE;
CREATE INDEX IF NOT EXISTS operational_analytics_snapshots_event_history
  ON operational_analytics_snapshots (organization_id, event_id, snapshot_version DESC);
CREATE INDEX IF NOT EXISTS operational_analytics_snapshots_status
  ON operational_analytics_snapshots (organization_id, status, generated_at DESC);

ALTER TABLE operational_analytics_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_analytics_snapshots FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS operational_analytics_snapshots_tenant_isolation ON operational_analytics_snapshots;
CREATE POLICY operational_analytics_snapshots_tenant_isolation ON operational_analytics_snapshots
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
