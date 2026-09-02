DROP INDEX IF EXISTS idx_automation_rules_org_scope_trigger;
ALTER TABLE automation_rules DROP CONSTRAINT IF EXISTS automation_rules_scope_check;
ALTER TABLE automation_rules ALTER COLUMN event_id SET NOT NULL;
ALTER TABLE automation_rules DROP COLUMN IF EXISTS scope;
