-- Advanced automation conditions are additive. Existing flat conditions remain
-- valid and are adapted to an implicit AND group at runtime.
ALTER TABLE automation_rules
  ADD COLUMN IF NOT EXISTS condition_tree JSONB,
  ADD COLUMN IF NOT EXISTS condition_schema_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE automation_executions
  ADD COLUMN IF NOT EXISTS condition_tree_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS condition_schema_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE automation_rules
  DROP CONSTRAINT IF EXISTS automation_rules_condition_schema_version_check;
ALTER TABLE automation_rules
  ADD CONSTRAINT automation_rules_condition_schema_version_check
  CHECK (condition_schema_version IN (1, 2));

ALTER TABLE automation_executions
  DROP CONSTRAINT IF EXISTS automation_executions_condition_schema_version_check;
ALTER TABLE automation_executions
  ADD CONSTRAINT automation_executions_condition_schema_version_check
  CHECK (condition_schema_version IN (1, 2));

CREATE INDEX IF NOT EXISTS idx_automation_rules_condition_schema
  ON automation_rules (organization_id, event_id, condition_schema_version);

-- The commercial catalog is the source of truth for the Enterprise-only tree.
-- Sparse/legacy plan rows retain their existing limits and default to false.
UPDATE plans
SET limits = limits || '{"allows_advanced_automations": false}'::jsonb,
    updated_at = NOW()
WHERE plan_code = 'standard' OR LOWER(name) IN ('standard', 'starter');

UPDATE plans
SET limits = limits || '{"allows_advanced_automations": false}'::jsonb,
    updated_at = NOW()
WHERE plan_code = 'pro' OR LOWER(name) IN ('pro', 'professional', 'legacy pro');

UPDATE plans
SET limits = limits || '{"allows_advanced_automations": true}'::jsonb,
    updated_at = NOW()
WHERE plan_code = 'enterprise' OR LOWER(name) = 'enterprise';
