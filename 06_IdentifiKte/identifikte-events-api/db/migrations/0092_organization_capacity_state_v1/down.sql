DROP INDEX IF EXISTS idx_automation_capacity_state_rule_event;

ALTER TABLE automation_capacity_rule_state
  DROP CONSTRAINT IF EXISTS automation_capacity_rule_state_pkey;

ALTER TABLE automation_capacity_rule_state
  ADD CONSTRAINT automation_capacity_rule_state_pkey PRIMARY KEY (automation_rule_id);
