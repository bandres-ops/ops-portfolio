DROP TABLE IF EXISTS automation_execution_reentries;
DROP INDEX IF EXISTS idx_automation_action_executions_claimable;
DROP INDEX IF EXISTS ux_automation_action_execution_idempotency;
ALTER TABLE automation_action_executions
  DROP COLUMN IF EXISTS idempotency_key, DROP COLUMN IF EXISTS next_retry_at,
  DROP COLUMN IF EXISTS locked_at, DROP COLUMN IF EXISTS locked_by, DROP COLUMN IF EXISTS error_code;
ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_depth_check;
ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_status_check;
ALTER TABLE automation_executions ADD CONSTRAINT automation_executions_status_check
  CHECK (status IN ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'RETRYING', 'SKIPPED', 'CANCELLED'));
ALTER TABLE automation_executions
  DROP COLUMN IF EXISTS correlation_id, DROP COLUMN IF EXISTS causation_id,
  DROP COLUMN IF EXISTS root_occurrence_id, DROP COLUMN IF EXISTS automation_depth,
  DROP COLUMN IF EXISTS rule_snapshot, DROP COLUMN IF EXISTS trigger_snapshot;
