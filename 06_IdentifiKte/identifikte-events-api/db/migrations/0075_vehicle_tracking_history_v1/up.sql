CREATE TABLE IF NOT EXISTS vehicle_tracker_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  tracker_staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vehicle_tracker_assignment_range CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_tracker_assignments_lookup
  ON vehicle_tracker_assignments (organization_id, event_id, vehicle_id, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_vehicle_tracker_assignments_staff
  ON vehicle_tracker_assignments (organization_id, event_id, tracker_staff_id, starts_at, ends_at);
CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicle_tracker_assignments_active
  ON vehicle_tracker_assignments (vehicle_id) WHERE ends_at IS NULL;

ALTER TABLE vehicle_tracker_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_tracker_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicle_tracker_assignments_tenant_isolation ON vehicle_tracker_assignments;
CREATE POLICY vehicle_tracker_assignments_tenant_isolation ON vehicle_tracker_assignments
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

INSERT INTO vehicle_tracker_assignments (organization_id, event_id, vehicle_id, tracker_staff_id, starts_at)
SELECT organization_id, event_id, id, tracker_staff_id, COALESCE(created_at, NOW())
FROM vehicles
WHERE tracker_mode = 'STAFF_PHONE' AND tracker_staff_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM vehicle_tracker_assignments existing WHERE existing.vehicle_id = vehicles.id);

CREATE OR REPLACE FUNCTION sync_vehicle_tracker_assignment() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tracker_mode = 'STAFF_PHONE' AND NEW.tracker_staff_id IS NOT NULL THEN
      INSERT INTO vehicle_tracker_assignments (organization_id, event_id, vehicle_id, tracker_staff_id, starts_at)
      VALUES (NEW.organization_id, NEW.event_id, NEW.id, NEW.tracker_staff_id, NEW.created_at);
    END IF;
  ELSIF OLD.tracker_mode IS DISTINCT FROM NEW.tracker_mode OR OLD.tracker_staff_id IS DISTINCT FROM NEW.tracker_staff_id THEN
    UPDATE vehicle_tracker_assignments SET ends_at = NEW.updated_at
      WHERE vehicle_id = NEW.id AND ends_at IS NULL;
    IF NEW.tracker_mode = 'STAFF_PHONE' AND NEW.tracker_staff_id IS NOT NULL THEN
      INSERT INTO vehicle_tracker_assignments (organization_id, event_id, vehicle_id, tracker_staff_id, starts_at)
      VALUES (NEW.organization_id, NEW.event_id, NEW.id, NEW.tracker_staff_id, NEW.updated_at);
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS vehicles_tracker_assignment_history ON vehicles;
CREATE TRIGGER vehicles_tracker_assignment_history
AFTER INSERT OR UPDATE OF tracker_mode, tracker_staff_id ON vehicles
FOR EACH ROW EXECUTE FUNCTION sync_vehicle_tracker_assignment();
