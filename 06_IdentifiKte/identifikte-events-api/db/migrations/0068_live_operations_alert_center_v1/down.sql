DROP INDEX IF EXISTS idx_internal_alerts_source;
DROP INDEX IF EXISTS idx_internal_alerts_assigned_staff;
DROP INDEX IF EXISTS idx_internal_alerts_event_lifecycle;
ALTER TABLE internal_alerts
  DROP COLUMN IF EXISTS resolution_note,
  DROP COLUMN IF EXISTS assigned_staff_id,
  DROP COLUMN IF EXISTS resolved_by,
  DROP COLUMN IF EXISTS acknowledged_by,
  DROP COLUMN IF EXISTS updated_at;
