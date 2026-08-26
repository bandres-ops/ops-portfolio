ALTER TABLE internal_alerts
  ADD COLUMN IF NOT EXISTS acknowledged_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolution_note VARCHAR(1000),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_internal_alerts_event_lifecycle
  ON internal_alerts(organization_id, event_id, status, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_internal_alerts_assigned_staff
  ON internal_alerts(organization_id, event_id, assigned_staff_id)
  WHERE assigned_staff_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_internal_alerts_source
  ON internal_alerts(organization_id, event_id, source_type, source_id);
