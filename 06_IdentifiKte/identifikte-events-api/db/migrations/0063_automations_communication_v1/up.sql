-- Communication V1 uniqueness: identical active communication slots are not
-- allowed to create duplicate reminders for the same event.
CREATE UNIQUE INDEX IF NOT EXISTS ux_automation_rules_active_communication_slot
  ON automation_rules (
    organization_id,
    event_id,
    trigger_type,
    COALESCE(trigger_config->>'minutes', trigger_config->>'hours_before', trigger_config->>'delay_hours', '')
  )
  WHERE enabled = TRUE
    AND deleted_at IS NULL
    AND trigger_type IN ('PAYMENT_PENDING_TOO_LONG', 'EVENT_STARTS_IN', 'EVENT_FINISHED');
