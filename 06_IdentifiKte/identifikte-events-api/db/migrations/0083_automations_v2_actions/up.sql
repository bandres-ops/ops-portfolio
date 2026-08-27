CREATE TABLE IF NOT EXISTS automation_action_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  automation_execution_id UUID NOT NULL REFERENCES automation_executions(id) ON DELETE CASCADE,
  action_id VARCHAR(120) NOT NULL,
  position INTEGER NOT NULL,
  action_type VARCHAR(80) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'RUNNING',
  attempt INTEGER NOT NULL DEFAULT 0,
  result_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message_safe VARCHAR(500),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (automation_execution_id, action_id),
  UNIQUE (automation_execution_id, position),
  CONSTRAINT automation_action_executions_status_check CHECK (status IN ('RUNNING', 'SUCCEEDED', 'FAILED_RETRYABLE', 'FAILED_PERMANENT', 'SKIPPED')),
  CONSTRAINT automation_action_executions_position_check CHECK (position >= 0)
);
CREATE INDEX IF NOT EXISTS idx_automation_action_executions_execution ON automation_action_executions (automation_execution_id, position);

CREATE TABLE IF NOT EXISTS internal_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  automation_execution_id UUID REFERENCES automation_executions(id) ON DELETE SET NULL,
  action_id VARCHAR(120) NOT NULL,
  recipient_staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  recipient_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  message VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  UNIQUE (organization_id, automation_execution_id, action_id, recipient_staff_id, recipient_user_id)
);
CREATE INDEX IF NOT EXISTS idx_internal_notifications_recipient ON internal_notifications (organization_id, event_id, recipient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_internal_notifications_staff ON internal_notifications (organization_id, event_id, recipient_staff_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_internal_notifications_staff_recipient
  ON internal_notifications (organization_id, automation_execution_id, action_id, recipient_staff_id)
  WHERE recipient_staff_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_internal_notifications_user_recipient
  ON internal_notifications (organization_id, automation_execution_id, action_id, recipient_user_id)
  WHERE recipient_user_id IS NOT NULL;

ALTER TABLE automation_action_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_action_executions FORCE ROW LEVEL SECURITY;
CREATE POLICY automation_action_executions_tenant_isolation ON automation_action_executions
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
ALTER TABLE internal_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE internal_notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY internal_notifications_tenant_isolation ON internal_notifications
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
