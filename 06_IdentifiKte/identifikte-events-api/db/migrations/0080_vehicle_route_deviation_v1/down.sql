DROP TABLE IF EXISTS vehicle_route_deviation_state;
ALTER TABLE vehicle_route_alert_rules
  DROP CONSTRAINT IF EXISTS vehicle_route_alert_rules_type_check;
ALTER TABLE vehicle_route_alert_rules
  ADD CONSTRAINT vehicle_route_alert_rules_type_check CHECK (type IN ('VEHICLE_OFFLINE', 'VEHICLE_STOPPED'));
ALTER TABLE vehicle_route_alert_rules DROP COLUMN IF EXISTS config;
