CREATE TABLE IF NOT EXISTS post_event_report_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  schema_version VARCHAR(64) NOT NULL,
  snapshot_version INTEGER NOT NULL CHECK (snapshot_version > 0),
  status VARCHAR(24) NOT NULL DEFAULT 'FINALIZED',
  source_cutoff_at TIMESTAMPTZ NOT NULL,
  compiled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalized_at TIMESTAMPTZ,
  operational_summary_snapshot_id UUID REFERENCES operational_analytics_snapshots(id) ON DELETE RESTRICT,
  operational_summary_version INTEGER,
  operational_summary_finalized_at TIMESTAMPTZ,
  report_data JSONB NOT NULL,
  quality_status VARCHAR(24) NOT NULL,
  quality_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  event_name_snapshot VARCHAR(500) NOT NULL,
  organization_name_snapshot VARCHAR(500),
  timezone_snapshot VARCHAR(80) NOT NULL,
  currency_snapshot VARCHAR(10),
  branding_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by_type VARCHAR(32) NOT NULL DEFAULT 'ADMIN',
  created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  supersedes_snapshot_id UUID REFERENCES post_event_report_snapshots(id) ON DELETE RESTRICT,
  superseded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT post_event_report_snapshot_status_check CHECK (status IN ('COMPILING', 'FINALIZED', 'FAILED')),
  CONSTRAINT post_event_report_snapshot_version_unique UNIQUE (event_id, snapshot_version)
);

CREATE UNIQUE INDEX IF NOT EXISTS post_event_report_current_snapshot_unique
  ON post_event_report_snapshots (event_id)
  WHERE status = 'FINALIZED' AND superseded_at IS NULL;
CREATE INDEX IF NOT EXISTS post_event_report_snapshots_event_history
  ON post_event_report_snapshots (organization_id, event_id, snapshot_version DESC);
CREATE INDEX IF NOT EXISTS post_event_report_snapshots_status
  ON post_event_report_snapshots (organization_id, status, created_at DESC);

ALTER TABLE post_event_report_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_event_report_snapshots FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS post_event_report_snapshots_tenant_isolation ON post_event_report_snapshots;
CREATE POLICY post_event_report_snapshots_tenant_isolation ON post_event_report_snapshots
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE OR REPLACE FUNCTION prevent_finalized_post_event_report_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'FINALIZED' AND (
    NEW.report_data IS DISTINCT FROM OLD.report_data
    OR NEW.branding_snapshot IS DISTINCT FROM OLD.branding_snapshot
    OR NEW.snapshot_version IS DISTINCT FROM OLD.snapshot_version
    OR NEW.schema_version IS DISTINCT FROM OLD.schema_version
    OR NEW.event_name_snapshot IS DISTINCT FROM OLD.event_name_snapshot
    OR NEW.organization_name_snapshot IS DISTINCT FROM OLD.organization_name_snapshot
    OR NEW.timezone_snapshot IS DISTINCT FROM OLD.timezone_snapshot
    OR NEW.currency_snapshot IS DISTINCT FROM OLD.currency_snapshot
  ) THEN
    RAISE EXCEPTION 'Finalized post-event report snapshots are immutable';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS post_event_report_snapshot_immutable ON post_event_report_snapshots;
CREATE TRIGGER post_event_report_snapshot_immutable
  BEFORE UPDATE ON post_event_report_snapshots
  FOR EACH ROW EXECUTE FUNCTION prevent_finalized_post_event_report_mutATION();
