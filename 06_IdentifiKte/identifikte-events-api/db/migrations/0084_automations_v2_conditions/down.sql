ALTER TABLE automation_executions DROP COLUMN IF EXISTS conditions_snapshot;
ALTER TABLE automation_rules DROP COLUMN IF EXISTS conditions;
