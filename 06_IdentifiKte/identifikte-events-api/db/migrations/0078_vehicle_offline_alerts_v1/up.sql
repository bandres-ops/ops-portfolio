ALTER TABLE vehicle_tracking_state
  ADD COLUMN IF NOT EXISTS offline_since TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS offline_occurrence_id UUID;

CREATE TABLE IF NOT EXISTS vehicle_route_alert_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  type VARCHAR(40) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  threshold_seconds INTEGER NOT NULL DEFAULT 600,
  severity VARCHAR(20) NOT NULL DEFAULT 'WARNING',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vehicle_route_alert_rules_type_check CHECK (type IN ('VEHICLE_OFFLINE')),
  CONSTRAINT vehicle_route_alert_rules_threshold_check CHECK (threshold_seconds IN (300, 600, 900, 1800, 3600)),
  CONSTRAINT vehicle_route_alert_rules_severity_check CHECK (severity IN ('WARNING', 'CRITICAL')),
  UNIQUE (event_id, type)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_route_alert_rules_event_enabled
  ON vehicle_route_alert_rules(organization_id, event_id, type, enabled);

ALTER TABLE vehicle_route_alert_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_route_alert_rules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vehicle_route_alert_rules_tenant_isolation ON vehicle_route_alert_rules;
CREATE POLICY vehicle_route_alert_rules_tenant_isolation ON vehicle_route_alert_rules
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE INDEX IF NOT EXISTS idx_vehicle_tracking_state_offline_occurrence
  ON vehicle_tracking_state(organization_id, event_id, tracking_status, offline_since)
  WHERE tracking_status = 'OFFLINE';

ALTER TABLE internal_alerts
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
