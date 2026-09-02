ALTER TABLE automation_rules
  ADD COLUMN IF NOT EXISTS scope VARCHAR(20) NOT NULL DEFAULT 'EVENT';

ALTER TABLE automation_rules ALTER COLUMN event_id DROP NOT NULL;
ALTER TABLE automation_rules DROP CONSTRAINT IF EXISTS automation_rules_scope_check;
ALTER TABLE automation_rules ADD CONSTRAINT automation_rules_scope_check
  CHECK ((scope = 'EVENT' AND event_id IS NOT NULL) OR (scope = 'ORGANIZATION' AND event_id IS NULL));

CREATE INDEX IF NOT EXISTS idx_automation_rules_org_scope_trigger
  ON automation_rules (organization_id, scope, trigger_type, enabled, event_id)
  WHERE deleted_at IS NULL;

ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_rules FORCE ROW LEVEL SECURITY;
