CREATE TABLE attendance_control_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  event_id UUID NOT NULL,
  control_id UUID NOT NULL,
  registration_id UUID NOT NULL,
  reported_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reason VARCHAR(120) NOT NULL CHECK (length(trim(reason)) > 0),
  notes VARCHAR(1000),
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING_REVIEW'
    CHECK (status IN ('PENDING_REVIEW', 'IN_CONTACT', 'LOCATED_VERIFIED', 'RESOLVED')),
  resolved_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attendance_incident_control_fk
    FOREIGN KEY (control_id, organization_id, event_id)
    REFERENCES attendance_controls (id, organization_id, event_id) ON DELETE RESTRICT,
  CONSTRAINT attendance_incident_roster_fk
    FOREIGN KEY (control_id, organization_id, event_id, registration_id)
    REFERENCES attendance_control_roster (control_id, organization_id, event_id, registration_id) ON DELETE RESTRICT,
  CONSTRAINT attendance_incident_resolution_check CHECK (
    (status = 'RESOLVED' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL)
    OR (status <> 'RESOLVED' AND resolved_by IS NULL AND resolved_at IS NULL)
  ),
  CONSTRAINT attendance_incident_id_org_event_unique UNIQUE (id, organization_id, event_id)
);

CREATE UNIQUE INDEX attendance_incident_active_unique
  ON attendance_control_incidents (control_id, registration_id)
  WHERE status <> 'RESOLVED';
CREATE INDEX attendance_incident_event_status_updated_idx
  ON attendance_control_incidents (organization_id, event_id, status, updated_at DESC);

CREATE TABLE attendance_control_incident_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL,
  organization_id UUID NOT NULL,
  event_id UUID NOT NULL,
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action VARCHAR(24) NOT NULL CHECK (action IN ('CREATED', 'STATUS_UPDATED', 'NOTE_ADDED')),
  previous_status VARCHAR(24),
  new_status VARCHAR(24) NOT NULL,
  note VARCHAR(1000),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attendance_incident_history_incident_fk
    FOREIGN KEY (incident_id, organization_id, event_id)
    REFERENCES attendance_control_incidents (id, organization_id, event_id) ON DELETE RESTRICT
);
CREATE INDEX attendance_incident_history_time_idx
  ON attendance_control_incident_history (incident_id, occurred_at DESC);

ALTER TABLE attendance_control_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_control_incidents FORCE ROW LEVEL SECURITY;
CREATE POLICY attendance_incidents_tenant_policy ON attendance_control_incidents
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);

ALTER TABLE attendance_control_incident_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_control_incident_history FORCE ROW LEVEL SECURITY;
CREATE POLICY attendance_incident_history_tenant_select ON attendance_control_incident_history FOR SELECT
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY attendance_incident_history_tenant_insert ON attendance_control_incident_history FOR INSERT
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
