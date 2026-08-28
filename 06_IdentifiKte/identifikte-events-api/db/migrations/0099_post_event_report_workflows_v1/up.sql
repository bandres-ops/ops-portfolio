CREATE TABLE IF NOT EXISTS post_event_report_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  workflow_version VARCHAR(64) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'PENDING',
  trigger_type VARCHAR(40) NOT NULL DEFAULT 'EVENT_FINISHED',
  trigger_id VARCHAR(160),
  event_finished_at TIMESTAMPTZ NOT NULL,
  not_before_at TIMESTAMPTZ NOT NULL,
  next_attempt_at TIMESTAMPTZ NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  wait_attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 8,
  current_step VARCHAR(48) NOT NULL DEFAULT 'WAIT_FOR_SETTLEMENT',
  operational_summary_snapshot_id UUID REFERENCES operational_analytics_snapshots(id) ON DELETE RESTRICT,
  report_snapshot_id UUID REFERENCES post_event_report_snapshots(id) ON DELETE RESTRICT,
  artifact_id UUID,
  quality_status VARCHAR(24),
  started_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  last_error_code VARCHAR(80),
  last_error_at TIMESTAMPTZ,
  lease_owner VARCHAR(160),
  lease_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT post_event_report_workflow_status_check CHECK (status IN (
    'PENDING', 'WAITING_FOR_SETTLEMENT', 'WAITING_FOR_OPERATIONAL_SUMMARY',
    'WAITING_FOR_DATA', 'COMPILING', 'GENERATING_REPORT', 'READY_TO_SEND',
    'RETRYING', 'FAILED', 'CANCELLED'
  )),
  CONSTRAINT post_event_report_workflow_step_check CHECK (current_step IN (
    'WAIT_FOR_SETTLEMENT', 'CHECK_READINESS', 'COMPILE_DATA',
    'CREATE_SNAPSHOT', 'GENERATE_ARTIFACT', 'READY_TO_SEND'
  )),
  CONSTRAINT post_event_report_workflow_identity_unique UNIQUE (organization_id, event_id, workflow_version)
);

CREATE INDEX IF NOT EXISTS post_event_report_workflows_due
  ON post_event_report_workflows (status, next_attempt_at, lease_expires_at, created_at);
CREATE INDEX IF NOT EXISTS post_event_report_workflows_event
  ON post_event_report_workflows (organization_id, event_id, created_at DESC);

ALTER TABLE post_event_report_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_event_report_workflows FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS post_event_report_workflows_tenant_isolation ON post_event_report_workflows;
CREATE POLICY post_event_report_workflows_tenant_isolation ON post_event_report_workflows
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE OR REPLACE FUNCTION touch_post_event_report_workflow_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS post_event_report_workflow_updated_at ON post_event_report_workflows;
CREATE TRIGGER post_event_report_workflow_updated_at
  BEFORE UPDATE ON post_event_report_workflows
  FOR EACH ROW EXECUTE FUNCTION touch_post_event_report_workflow_updated_at();
