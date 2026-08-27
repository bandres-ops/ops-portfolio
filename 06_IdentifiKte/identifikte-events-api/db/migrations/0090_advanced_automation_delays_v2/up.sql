ALTER TABLE automation_rules
  ADD COLUMN IF NOT EXISTS execution_plan JSONB;

ALTER TABLE automation_executions
  ADD COLUMN IF NOT EXISTS execution_plan_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS current_step INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS resume_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS event_start_snapshot TIMESTAMPTZ;

ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_status_check;
ALTER TABLE automation_executions ADD CONSTRAINT automation_executions_status_check
  CHECK (status IN ('PENDING', 'RUNNING', 'WAITING', 'SUCCEEDED', 'FAILED', 'PARTIALLY_FAILED', 'RETRYING', 'SKIPPED', 'CANCELLED'));
ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_current_step_check;
ALTER TABLE automation_executions ADD CONSTRAINT automation_executions_current_step_check CHECK (current_step >= 0);

CREATE INDEX IF NOT EXISTS idx_automation_executions_waiting
  ON automation_executions (status, resume_at, created_at)
  WHERE status = 'WAITING';
