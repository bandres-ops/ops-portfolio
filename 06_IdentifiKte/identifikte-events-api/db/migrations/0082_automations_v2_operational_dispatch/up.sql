CREATE TABLE IF NOT EXISTS automation_operational_dispatches (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  operational_event_id UUID NOT NULL REFERENCES operational_events(id) ON DELETE CASCADE,
  trigger_type VARCHAR(100) NOT NULL,
  dispatched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, operational_event_id, trigger_type)
);
CREATE INDEX IF NOT EXISTS idx_automation_operational_dispatches_event ON automation_operational_dispatches (organization_id, event_id, dispatched_at DESC);
ALTER TABLE automation_operational_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_operational_dispatches FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS automation_operational_dispatches_tenant_isolation ON automation_operational_dispatches;
CREATE POLICY automation_operational_dispatches_tenant_isolation ON automation_operational_dispatches
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

-- Existing facts predate V2 and must not replay when a new rule is created later.
INSERT INTO automation_operational_dispatches (organization_id, event_id, operational_event_id, trigger_type)
SELECT organization_id, event_id, id,
  CASE type
    WHEN 'CHECKPOINT_REACHED' THEN 'checkpoint.entered'
    WHEN 'STAFF_GPS_LOST' THEN 'staff.gps_lost'
    WHEN 'STAFF_GPS_RESTORED' THEN 'staff.gps_restored'
    WHEN 'INCIDENT_CREATED' THEN 'incident.created'
    WHEN 'INCIDENT_RESOLVED' THEN 'incident.resolved'
    WHEN 'VEHICLE_OFFLINE' THEN 'vehicle.offline'
    WHEN 'VEHICLE_ONLINE' THEN 'vehicle.online'
    WHEN 'VEHICLE_CHECKPOINT_REACHED' THEN 'vehicle.checkpoint_reached'
    WHEN 'VEHICLE_ROUTE_DEVIATED' THEN 'vehicle.route_deviation'
  END
FROM operational_events
WHERE type IN ('CHECKPOINT_REACHED','STAFF_GPS_LOST','STAFF_GPS_RESTORED','INCIDENT_CREATED','INCIDENT_RESOLVED','VEHICLE_OFFLINE','VEHICLE_ONLINE','VEHICLE_CHECKPOINT_REACHED','VEHICLE_ROUTE_DEVIATED')
ON CONFLICT DO NOTHING;
