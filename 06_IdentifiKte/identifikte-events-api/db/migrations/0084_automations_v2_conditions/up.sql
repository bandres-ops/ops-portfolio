ALTER TABLE automation_rules ADD COLUMN IF NOT EXISTS conditions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE automation_executions ADD COLUMN IF NOT EXISTS conditions_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS idx_automation_rules_conditions ON automation_rules (organization_id, event_id);
