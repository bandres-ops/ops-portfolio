DELETE FROM vehicle_route_alert_rules WHERE type = 'VEHICLE_STOPPED';
ALTER TABLE vehicle_route_alert_rules
  DROP CONSTRAINT IF EXISTS vehicle_route_alert_rules_type_check;

ALTER TABLE vehicle_route_alert_rules
  ADD CONSTRAINT vehicle_route_alert_rules_type_check CHECK (type IN ('VEHICLE_OFFLINE'));
