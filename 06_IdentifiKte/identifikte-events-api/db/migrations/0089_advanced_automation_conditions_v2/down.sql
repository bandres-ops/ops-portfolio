DROP INDEX IF EXISTS idx_automation_rules_condition_schema;
ALTER TABLE automation_executions DROP CONSTRAINT IF EXISTS automation_executions_condition_schema_version_check;
ALTER TABLE automation_rules DROP CONSTRAINT IF EXISTS automation_rules_condition_schema_version_check;
ALTER TABLE automation_executions DROP COLUMN IF EXISTS condition_tree_snapshot;
ALTER TABLE automation_executions DROP COLUMN IF EXISTS condition_schema_version;
ALTER TABLE automation_rules DROP COLUMN IF EXISTS condition_tree;
ALTER TABLE automation_rules DROP COLUMN IF EXISTS condition_schema_version;
