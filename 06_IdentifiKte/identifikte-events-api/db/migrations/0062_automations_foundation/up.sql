-- Automations V1 foundation. This stores configurable internal rules only;
-- no customer code, SQL, arbitrary URLs, or executable expressions are stored.
CREATE TABLE IF NOT EXISTS automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  trigger_type VARCHAR(80) NOT NULL,
  trigger_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  action_type VARCHAR(80) NOT NULL,
  action_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT automation_rules_name_check CHECK (length(trim(name)) BETWEEN 1 AND 160),
  CONSTRAINT automation_rules_config_object_check CHECK (jsonb_typeof(trigger_config) = 'object' AND jsonb_typeof(action_config) = 'object')
);

CREATE TABLE IF NOT EXISTS automation_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  automation_rule_id UUID NOT NULL REFERENCES automation_rules(id) ON DELETE RESTRICT,
  trigger_type VARCHAR(80) NOT NULL,
  trigger_reference VARCHAR(255) NOT NULL,
  idempotency_key VARCHAR(500) NOT NULL,
  action_type VARCHAR(80) NOT NULL,
  action_config_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  attempt INTEGER NOT NULL DEFAULT 0,
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  next_retry_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  locked_by VARCHAR(255),
  error_code VARCHAR(120),
  error_message_safe VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT automation_executions_status_check CHECK (status IN ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'RETRYING', 'SKIPPED', 'CANCELLED')),
  CONSTRAINT automation_executions_attempt_check CHECK (attempt >= 0),
  CONSTRAINT automation_executions_config_object_check CHECK (jsonb_typeof(action_config_snapshot) = 'object')
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_automation_execution_idempotency
  ON automation_executions(automation_rule_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_automation_rules_event_active
  ON automation_rules(organization_id, event_id, enabled, updated_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_automation_executions_claimable
  ON automation_executions(status, scheduled_for, next_retry_at, created_at);
CREATE INDEX IF NOT EXISTS idx_automation_executions_rule_history
  ON automation_executions(organization_id, event_id, automation_rule_id, created_at DESC);

ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_rules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS automation_rules_tenant_isolation ON automation_rules;
CREATE POLICY automation_rules_tenant_isolation ON automation_rules
  USING (
    organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
    OR current_setting('app.is_superadmin', TRUE) = '1'
  )
  WITH CHECK (
    organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
    OR current_setting('app.is_superadmin', TRUE) = '1'
  );

ALTER TABLE automation_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_executions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS automation_executions_tenant_isolation ON automation_executions;
CREATE POLICY automation_executions_tenant_isolation ON automation_executions
  USING (
    organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
    OR current_setting('app.is_superadmin', TRUE) = '1'
  )
  WITH CHECK (
    organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
    OR current_setting('app.is_superadmin', TRUE) = '1'
  );
