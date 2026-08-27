ALTER TABLE internal_alerts DROP COLUMN IF EXISTS metadata;
DROP INDEX IF EXISTS idx_vehicle_tracking_state_offline_occurrence;
DROP TABLE IF EXISTS vehicle_route_alert_rules;
ALTER TABLE vehicle_tracking_state
  DROP COLUMN IF EXISTS offline_since,
  DROP COLUMN IF EXISTS offline_occurrence_id;
