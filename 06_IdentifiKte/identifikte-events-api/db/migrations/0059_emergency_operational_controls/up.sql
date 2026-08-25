CREATE TABLE IF NOT EXISTS emergency_controls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope VARCHAR(20) NOT NULL CHECK (scope IN ('global', 'organization', 'event')),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events_base(id) ON DELETE CASCADE,
  pause_checkouts BOOLEAN NOT NULL DEFAULT FALSE,
  pause_sales BOOLEAN NOT NULL DEFAULT FALSE,
  pause_registrations BOOLEAN NOT NULL DEFAULT FALSE,
  pause_manual_operations BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  activated_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  deactivated_at TIMESTAMPTZ,
  deactivated_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  deactivation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((scope = 'global' AND organization_id IS NULL AND event_id IS NULL)
    OR (scope = 'organization' AND organization_id IS NOT NULL AND event_id IS NULL)
    OR (scope = 'event' AND event_id IS NOT NULL)),
  CHECK (scope <> 'global' OR (pause_checkouts AND NOT pause_sales AND NOT pause_registrations AND NOT pause_manual_operations)),
  CHECK (active OR (deactivated_at IS NOT NULL AND deactivated_by IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_emergency_global_active
  ON emergency_controls(scope) WHERE active AND scope = 'global';
CREATE UNIQUE INDEX IF NOT EXISTS ux_emergency_organization_active
  ON emergency_controls(scope, organization_id) WHERE active AND scope = 'organization';
CREATE UNIQUE INDEX IF NOT EXISTS ux_emergency_event_active
  ON emergency_controls(scope, event_id) WHERE active AND scope = 'event';
CREATE INDEX IF NOT EXISTS idx_emergency_controls_active_lookup
  ON emergency_controls(active, scope, organization_id, event_id);
