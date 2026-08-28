CREATE TABLE IF NOT EXISTS post_event_report_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  report_snapshot_id UUID NOT NULL REFERENCES post_event_report_snapshots(id) ON DELETE RESTRICT,
  format VARCHAR(16) NOT NULL,
  template_version VARCHAR(128) NOT NULL,
  storage_provider VARCHAR(20),
  storage_key TEXT,
  content_type VARCHAR(150) NOT NULL DEFAULT 'text/html; charset=utf-8',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  checksum VARCHAR(128),
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ready_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  error_code VARCHAR(80),
  CONSTRAINT post_event_report_artifact_status_check CHECK (status IN ('PENDING', 'GENERATING', 'READY', 'FAILED')),
  CONSTRAINT post_event_report_artifact_format_check CHECK (format IN ('HTML', 'PDF')),
  CONSTRAINT post_event_report_artifact_size_check CHECK (size_bytes >= 0),
  CONSTRAINT post_event_report_artifact_identity_unique UNIQUE (report_snapshot_id, format, template_version),
  CONSTRAINT post_event_report_artifact_storage_unique UNIQUE (storage_provider, storage_key)
);

CREATE INDEX IF NOT EXISTS post_event_report_artifacts_event
  ON post_event_report_artifacts (organization_id, event_id, created_at DESC);
CREATE INDEX IF NOT EXISTS post_event_report_artifacts_snapshot
  ON post_event_report_artifacts (organization_id, report_snapshot_id, format, template_version);

ALTER TABLE post_event_report_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_event_report_artifacts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS post_event_report_artifacts_tenant_isolation ON post_event_report_artifacts;
CREATE POLICY post_event_report_artifacts_tenant_isolation ON post_event_report_artifacts
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE post_event_report_workflows
  ADD CONSTRAINT post_event_report_workflow_artifact_fk
  FOREIGN KEY (artifact_id) REFERENCES post_event_report_artifacts(id) ON DELETE RESTRICT;

ALTER TABLE post_event_report_deliveries
  ADD CONSTRAINT post_event_report_delivery_artifact_fk
  FOREIGN KEY (artifact_id) REFERENCES post_event_report_artifacts(id) ON DELETE RESTRICT;
