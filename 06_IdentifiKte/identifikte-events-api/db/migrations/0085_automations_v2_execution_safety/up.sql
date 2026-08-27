ALTER TABLE automation_executions
  ADD COLUMN IF NOT EXISTS correlation_id UUID,
  ADD COLUMN IF NOT EXISTS causation_id UUID,
  ADD COLUMN IF NOT EXISTS root_occurrence_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS automation_depth INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rule_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS trigger_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_status_check;
ALTER TABLE automation_executions ADD CONSTRAINT automation_executions_status_check
  CHECK (status IN ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'PARTIALLY_FAILED', 'RETRYING', 'SKIPPED', 'CANCELLED'));
ALTER TABLE automation_executions ADD CONSTRAINT automation_executions_depth_check CHECK (automation_depth BETWEEN 0 AND 5);

ALTER TABLE automation_action_executions
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(255),
  ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_by VARCHAR(255),
  ADD COLUMN IF NOT EXISTS error_code VARCHAR(120);
CREATE UNIQUE INDEX IF NOT EXISTS ux_automation_action_execution_idempotency
  ON automation_action_executions (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_automation_action_executions_claimable
  ON automation_action_executions (status, next_retry_at, locked_at);

CREATE TABLE IF NOT EXISTS automation_execution_reentries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  automation_rule_id UUID NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
  correlation_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, automation_rule_id, correlation_id)
);
CREATE INDEX IF NOT EXISTS idx_automation_execution_reentries_event
  ON automation_execution_reentries (organization_id, event_id, created_at DESC);
ALTER TABLE automation_execution_reentries ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_execution_reentries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS automation_execution_reentries_tenant_isolation ON automation_execution_reentries;
CREATE POLICY automation_execution_reentries_tenant_isolation ON automation_execution_reentries
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
