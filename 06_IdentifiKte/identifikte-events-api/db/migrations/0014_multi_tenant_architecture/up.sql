-- 1. Create organizations table
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 2. Insert Default Organization
INSERT INTO organizations (id, name) VALUES ('00000000-0000-0000-0000-000000000001', 'Default Organization') ON CONFLICT DO NOTHING;

-- 3. Add organization_id to all tables
-- Users
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE users SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;

-- Events
DROP VIEW IF EXISTS events;
ALTER TABLE events_base ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE events_base SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE events_base ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;
CREATE VIEW events AS SELECT * FROM events_base WHERE deleted_at IS NULL;

-- Registrations
DROP VIEW IF EXISTS registrations;
ALTER TABLE registrations_base ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE registrations_base SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE registrations_base ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;
CREATE VIEW registrations AS SELECT * FROM registrations_base WHERE deleted_at IS NULL;

-- Staff
ALTER TABLE staff ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE staff SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE staff ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Staff Locations
ALTER TABLE staff_locations ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE staff_locations SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE staff_locations ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Scans
ALTER TABLE scans ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE scans SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE scans ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Audit Logs
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE audit_logs SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE audit_logs ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Auth Refresh Sessions
ALTER TABLE auth_refresh_sessions ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE auth_refresh_sessions SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE auth_refresh_sessions ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Password Reset Tokens
ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE password_reset_tokens SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE password_reset_tokens ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Email Jobs
ALTER TABLE email_jobs ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE email_jobs SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE email_jobs ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Staff Geofence Status
ALTER TABLE staff_geofence_status ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
UPDATE staff_geofence_status SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE organization_id IS NULL;
ALTER TABLE staff_geofence_status ALTER COLUMN organization_id SET DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid;

-- Make them NOT NULL after setting the data
ALTER TABLE users ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE events_base ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE registrations_base ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE staff ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE staff_locations ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE scans ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE audit_logs ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE auth_refresh_sessions ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE password_reset_tokens ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE email_jobs ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE staff_geofence_status ALTER COLUMN organization_id SET NOT NULL;

-- 4. Enable RLS
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE events_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE registrations_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_refresh_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_geofence_status ENABLE ROW LEVEL SECURITY;

-- 5. Create Policies

CREATE POLICY tenant_isolation_organizations ON organizations
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_users ON users
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_events ON events_base
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

-- Special public policy for events: allow SELECT if status is active
CREATE POLICY public_read_events ON events_base FOR SELECT
  USING (status = 'active');

CREATE POLICY tenant_isolation_registrations ON registrations_base
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_staff ON staff
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_staff_locations ON staff_locations
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_scans ON scans
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_audit_logs ON audit_logs
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_auth_refresh_sessions ON auth_refresh_sessions
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_password_reset_tokens ON password_reset_tokens
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_email_jobs ON email_jobs
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY tenant_isolation_staff_geofence_status ON staff_geofence_status
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );
