DROP INDEX IF EXISTS idx_automation_executions_waiting;
ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_current_step_check;
ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_status_check;
ALTER TABLE automation_executions ADD CONSTRAINT automation_executions_status_check
  CHECK (status IN ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'RETRYING', 'SKIPPED', 'CANCELLED'));
ALTER TABLE automation_executions DROP COLUMN IF EXISTS event_start_snapshot;
ALTER TABLE automation_executions DROP COLUMN IF EXISTS resume_at;
ALTER TABLE automation_executions DROP COLUMN IF EXISTS current_step;
ALTER TABLE automation_executions DROP COLUMN IF EXISTS execution_plan_snapshot;
ALTER TABLE automation_rules DROP COLUMN IF EXISTS execution_plan;
