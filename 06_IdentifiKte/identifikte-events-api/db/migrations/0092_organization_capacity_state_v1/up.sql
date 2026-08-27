-- Organization-scoped capacity rules need one crossing baseline per source event.
-- Existing event-scoped rows remain valid; no historical data is removed.
ALTER TABLE automation_capacity_rule_state
  DROP CONSTRAINT IF EXISTS automation_capacity_rule_state_pkey;

ALTER TABLE automation_capacity_rule_state
  ADD CONSTRAINT automation_capacity_rule_state_pkey PRIMARY KEY (automation_rule_id, event_id);

CREATE INDEX IF NOT EXISTS idx_automation_capacity_state_rule_event
  ON automation_capacity_rule_state (automation_rule_id, event_id);
