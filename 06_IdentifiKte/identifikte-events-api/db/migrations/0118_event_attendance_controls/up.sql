-- Additive participant attendance controls. Existing check-in, scans and
-- geofence checkpoint tables remain untouched.
CREATE UNIQUE INDEX events_id_organization_id_unique
  ON events_base (id, organization_id);

CREATE UNIQUE INDEX registrations_id_organization_event_unique
  ON registrations_base (id, organization_id, event_id);

CREATE TABLE attendance_controls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  event_id UUID NOT NULL,
  name VARCHAR(160) NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  status VARCHAR(12) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'OPEN', 'CLOSED')),
  archived_at TIMESTAMPTZ,
  archived_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at TIMESTAMPTZ,
  opened_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attendance_controls_event_org_fk
    FOREIGN KEY (event_id, organization_id) REFERENCES events_base (id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT attendance_controls_id_org_event_unique UNIQUE (id, organization_id, event_id),
  CONSTRAINT attendance_controls_position_unique UNIQUE (organization_id, event_id, position),
  CONSTRAINT attendance_controls_lifecycle_check CHECK (
    (status = 'DRAFT' AND opened_at IS NULL AND opened_by IS NULL AND closed_at IS NULL AND closed_by IS NULL)
    OR (status = 'OPEN' AND opened_at IS NOT NULL AND opened_by IS NOT NULL AND closed_at IS NULL AND closed_by IS NULL)
    OR (status = 'CLOSED' AND opened_at IS NOT NULL AND opened_by IS NOT NULL AND closed_at IS NOT NULL AND closed_by IS NOT NULL)
  ),
  CONSTRAINT attendance_controls_archive_check CHECK (archived_at IS NULL OR status = 'DRAFT')
);

CREATE TABLE attendance_control_roster (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  event_id UUID NOT NULL,
  control_id UUID NOT NULL,
  registration_id UUID NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  included_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  included_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  excluded_at TIMESTAMPTZ,
  excluded_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  exclusion_reason VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attendance_roster_control_fk FOREIGN KEY (control_id, organization_id, event_id)
    REFERENCES attendance_controls (id, organization_id, event_id) ON DELETE RESTRICT,
  CONSTRAINT attendance_roster_registration_fk FOREIGN KEY (registration_id, organization_id, event_id)
    REFERENCES registrations_base (id, organization_id, event_id) ON DELETE RESTRICT,
  CONSTRAINT attendance_roster_inclusion_consistency CHECK (
    (is_active AND excluded_at IS NULL AND excluded_by IS NULL AND exclusion_reason IS NULL)
    OR (NOT is_active AND excluded_at IS NOT NULL AND excluded_by IS NOT NULL AND length(trim(exclusion_reason)) > 0)
  ),
  CONSTRAINT attendance_roster_control_registration_unique UNIQUE (control_id, registration_id),
  CONSTRAINT attendance_roster_presence_fk_key UNIQUE (control_id, organization_id, event_id, registration_id),
  CONSTRAINT attendance_roster_id_org_event_unique UNIQUE (id, organization_id, event_id)
);

CREATE TABLE attendance_control_presence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  event_id UUID NOT NULL,
  control_id UUID NOT NULL,
  registration_id UUID NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  source VARCHAR(20) NOT NULL CHECK (source IN ('QR_V1', 'QR_V2', 'QR_P1', 'MANUAL')),
  client_scan_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attendance_presence_roster_fk FOREIGN KEY (control_id, organization_id, event_id, registration_id)
    REFERENCES attendance_control_roster (control_id, organization_id, event_id, registration_id) ON DELETE RESTRICT,
  CONSTRAINT attendance_presence_control_registration_unique UNIQUE (control_id, registration_id),
  CONSTRAINT attendance_presence_registration_tenant_key UNIQUE (control_id, organization_id, event_id, registration_id),
  CONSTRAINT attendance_presence_id_org_event_unique UNIQUE (id, organization_id, event_id)
);

CREATE UNIQUE INDEX attendance_presence_client_scan_unique
  ON attendance_control_presence (organization_id, event_id, control_id, client_scan_id)
  WHERE client_scan_id IS NOT NULL;
CREATE INDEX attendance_roster_active_list_idx
  ON attendance_control_roster (control_id, registration_id) WHERE is_active;
CREATE INDEX attendance_presence_active_list_idx
  ON attendance_control_presence (control_id, registration_id) WHERE is_active;
CREATE INDEX attendance_controls_event_order_idx
  ON attendance_controls (organization_id, event_id, position) WHERE archived_at IS NULL;

CREATE TABLE attendance_control_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  event_id UUID NOT NULL,
  control_id UUID NOT NULL,
  registration_id UUID,
  action VARCHAR(32) NOT NULL CHECK (action IN (
    'CONTROL_CREATED', 'CONTROL_UPDATED', 'CONTROL_OPENED', 'CONTROL_CLOSED', 'CONTROL_ARCHIVED',
    'ROSTER_ADDED', 'ROSTER_EXCLUDED', 'PRESENCE_RECORDED', 'PRESENCE_REVOKED'
  )),
  previous_state VARCHAR(16),
  new_state VARCHAR(16),
  reason VARCHAR(500),
  source VARCHAR(20),
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attendance_history_control_fk FOREIGN KEY (control_id, organization_id, event_id)
    REFERENCES attendance_controls (id, organization_id, event_id) ON DELETE RESTRICT,
  CONSTRAINT attendance_history_registration_fk FOREIGN KEY (registration_id, organization_id, event_id)
    REFERENCES registrations_base (id, organization_id, event_id) ON DELETE RESTRICT
);

CREATE INDEX attendance_history_control_time_idx
  ON attendance_control_history (control_id, occurred_at DESC, id DESC);

ALTER TABLE attendance_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_controls FORCE ROW LEVEL SECURITY;
CREATE POLICY attendance_controls_tenant_policy ON attendance_controls
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);

ALTER TABLE attendance_control_roster ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_control_roster FORCE ROW LEVEL SECURITY;
CREATE POLICY attendance_roster_tenant_policy ON attendance_control_roster
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);

ALTER TABLE attendance_control_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_control_presence FORCE ROW LEVEL SECURITY;
CREATE POLICY attendance_presence_tenant_policy ON attendance_control_presence
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);

ALTER TABLE attendance_control_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_control_history FORCE ROW LEVEL SECURITY;
CREATE POLICY attendance_history_tenant_select ON attendance_control_history FOR SELECT
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY attendance_history_tenant_insert ON attendance_control_history FOR INSERT
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
