CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  last_login TIMESTAMP,
  CONSTRAINT users_role_check CHECK (role IN ('superadmin', 'admin', 'staff')),
  CONSTRAINT users_status_check CHECK (status IN ('active', 'inactive', 'suspended'))
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  superadmin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  admin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  slug VARCHAR(255) NOT NULL UNIQUE,
  start_date TIMESTAMP NOT NULL,
  end_date TIMESTAMP NOT NULL,
  location JSONB NOT NULL DEFAULT '{}'::jsonb,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(50) NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT events_status_check CHECK (status IN ('draft', 'active', 'finished', 'archived')),
  CONSTRAINT events_dates_check CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS idx_events_admin_id ON events(admin_id);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_start_date ON events(start_date);

CREATE TABLE IF NOT EXISTS registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  ticket_type VARCHAR(100),
  ticket_price DECIMAL(10, 2),
  payment_status VARCHAR(50) NOT NULL DEFAULT 'pending',
  payment_id VARCHAR(255),
  qr_code VARCHAR(255) UNIQUE,
  qr_image_url VARCHAR(500),
  checked_in BOOLEAN NOT NULL DEFAULT FALSE,
  checked_in_at TIMESTAMP,
  additional_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMP,
  CONSTRAINT registrations_payment_status_check CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  CONSTRAINT registrations_ticket_price_check CHECK (ticket_price IS NULL OR ticket_price >= 0),
  UNIQUE(event_id, email)
);

CREATE INDEX IF NOT EXISTS idx_registrations_event_id ON registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_registrations_email ON registrations(email);
CREATE INDEX IF NOT EXISTS idx_registrations_payment_status ON registrations(payment_status);
CREATE INDEX IF NOT EXISTS idx_registrations_checked_in ON registrations(checked_in);

CREATE TABLE IF NOT EXISTS staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'checker',
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  last_active TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT staff_role_check CHECK (role IN ('coordinator', 'checker', 'lead')),
  CONSTRAINT staff_status_check CHECK (status IN ('active', 'inactive', 'suspended')),
  UNIQUE(event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_event_id ON staff(event_id);
CREATE INDEX IF NOT EXISTS idx_staff_user_id ON staff(user_id);

CREATE TABLE IF NOT EXISTS staff_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  latitude DECIMAL(10, 8),
  longitude DECIMAL(11, 8),
  accuracy FLOAT,
  timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT staff_locations_latitude_check CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT staff_locations_longitude_check CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CONSTRAINT staff_locations_accuracy_check CHECK (accuracy IS NULL OR accuracy >= 0)
);

CREATE INDEX IF NOT EXISTS idx_staff_locations_event_id_timestamp ON staff_locations(event_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_staff_locations_staff_id_timestamp ON staff_locations(staff_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  scanned_at TIMESTAMP NOT NULL DEFAULT NOW(),
  latitude DECIMAL(10, 8),
  longitude DECIMAL(11, 8),
  CONSTRAINT scans_latitude_check CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT scans_longitude_check CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE INDEX IF NOT EXISTS idx_scans_event_id ON scans(event_id);
CREATE INDEX IF NOT EXISTS idx_scans_staff_id ON scans(staff_id);
CREATE INDEX IF NOT EXISTS idx_scans_scanned_at ON scans(scanned_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  action VARCHAR(100),
  resource_type VARCHAR(50),
  resource_id UUID,
  change_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_id ON audit_logs(event_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE TABLE IF NOT EXISTS auth_refresh_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id UUID NOT NULL,
  jti UUID NOT NULL UNIQUE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_ip VARCHAR(45),
  created_user_agent TEXT,
  last_used_at TIMESTAMPTZ,
  last_ip VARCHAR(45),
  last_user_agent TEXT,
  revoked_at TIMESTAMPTZ,
  revoked_reason VARCHAR(64),
  replaced_by_jti UUID,
  CONSTRAINT auth_refresh_sessions_reason_check CHECK (
    revoked_reason IS NULL
    OR revoked_reason IN ('logout', 'rotated', 'reuse_detected', 'expired', 'manual_revocation')
  )
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_user_id ON auth_refresh_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_family_id ON auth_refresh_sessions(family_id);
CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_active ON auth_refresh_sessions(user_id, revoked_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_refresh_sessions_token_hash ON auth_refresh_sessions(token_hash);
ALTER TABLE events
ADD COLUMN IF NOT EXISTS registration_form_schema JSONB NOT NULL DEFAULT '{
  "version": 1,
  "title": "Formulario de inscripcion",
  "description": "Datos requeridos para registrar a cada asistente.",
  "submitLabel": "Enviar inscripcion",
  "fields": [
    {
      "id": "full_name",
      "key": "full_name",
      "label": "Nombre completo",
      "type": "text",
      "required": true,
      "placeholder": "Tu nombre y apellido",
      "helpText": "",
      "order": 0,
      "system": true,
      "locked": true,
      "options": [],
      "min": null,
      "max": null,
      "step": null,
      "defaultValue": ""
    },
    {
      "id": "email",
      "key": "email",
      "label": "Email",
      "type": "text",
      "required": true,
      "placeholder": "tu@email.com",
      "helpText": "",
      "order": 1,
      "system": true,
      "locked": true,
      "options": [],
      "min": null,
      "max": null,
      "step": null,
      "defaultValue": ""
    },
    {
      "id": "phone",
      "key": "phone",
      "label": "Telefono",
      "type": "text",
      "required": true,
      "placeholder": "+54 11 1234 5678",
      "helpText": "",
      "order": 2,
      "system": true,
      "locked": true,
      "options": [],
      "min": null,
      "max": null,
      "step": null,
      "defaultValue": ""
    },
    {
      "id": "ticket_type",
      "key": "ticket_type",
      "label": "Tipo de entrada",
      "type": "text",
      "required": true,
      "placeholder": "General",
      "helpText": "",
      "order": 3,
      "system": true,
      "locked": true,
      "options": [],
      "min": null,
      "max": null,
      "step": null,
      "defaultValue": ""
    }
  ]
}'::jsonb;
ALTER TABLE registrations
  DROP CONSTRAINT IF EXISTS registrations_payment_status_check;

ALTER TABLE registrations
  ADD CONSTRAINT registrations_payment_status_check
  CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded'));
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_ip VARCHAR(45),
  used_user_agent TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  requested_ip VARCHAR(45),
  requested_user_agent TEXT
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at ON password_reset_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token_hash ON password_reset_tokens(token_hash);
BEGIN;

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS role VARCHAR(50),
  ADD COLUMN IF NOT EXISTS entity VARCHAR(100),
  ADD COLUMN IF NOT EXISTS entity_id UUID,
  ADD COLUMN IF NOT EXISTS ip INET,
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS details JSONB;

UPDATE audit_logs a
SET
  role = COALESCE(a.role, u.role),
  entity = COALESCE(a.entity, a.resource_type),
  entity_id = COALESCE(a.entity_id, a.resource_id),
  details = COALESCE(a.details, a.change_data)
FROM users u
WHERE u.id = a.user_id;

ALTER TABLE audit_logs
  ALTER COLUMN role SET NOT NULL,
  ALTER COLUMN entity SET NOT NULL,
  ALTER COLUMN details SET DEFAULT '{}'::jsonb,
  ALTER COLUMN details SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp
  ON audit_logs (timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
  ON audit_logs (user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
  ON audit_logs (action, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON audit_logs (entity, entity_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event_id
  ON audit_logs (event_id, timestamp DESC);

COMMIT;
CREATE TABLE IF NOT EXISTS email_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type VARCHAR(64) NOT NULL,
  recipient_email VARCHAR(320) NOT NULL,
  payload JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 25),
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  locked_by VARCHAR(255),
  last_error TEXT,
  last_error_code VARCHAR(128),
  sent_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_jobs_status_available
  ON email_jobs (status, available_at, created_at);

CREATE INDEX IF NOT EXISTS idx_email_jobs_processing_lock
  ON email_jobs (status, locked_at);

CREATE INDEX IF NOT EXISTS idx_email_jobs_job_type
  ON email_jobs (job_type, created_at DESC);
-- Rename tables to base tables
ALTER TABLE events RENAME TO events_base;
ALTER TABLE registrations RENAME TO registrations_base;

-- Add deleted_at columns
ALTER TABLE events_base ADD COLUMN deleted_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_events_deleted_at ON events_base(deleted_at);

ALTER TABLE registrations_base ADD COLUMN deleted_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_registrations_deleted_at ON registrations_base(deleted_at);

-- Create updatable views that replace the original tables
CREATE VIEW events AS 
SELECT * FROM events_base WHERE deleted_at IS NULL;

CREATE VIEW registrations AS 
SELECT * FROM registrations_base WHERE deleted_at IS NULL;

-- Ensure that INSERTs into views get default values correctly by setting column defaults on views if needed,
-- but postgres automatically routes inserts to the underlying table.
CREATE TABLE staff_geofence_status (
    staff_id UUID REFERENCES staff(id) ON DELETE CASCADE,
    event_id UUID REFERENCES events_base(id) ON DELETE CASCADE,
    checkpoint_id TEXT NOT NULL,
    is_inside BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (staff_id, event_id, checkpoint_id)
);

CREATE INDEX idx_staff_geofence_status_event ON staff_geofence_status(event_id);
-- Migration 0010: Add GIN trigram indexes for performant ILIKE search on registrations
-- Requires pg_trgm extension (available by default in most PostgreSQL installations).
-- These indexes replace sequential full-table scans that degrade performance on large event
-- registration tables (thousands of rows) when using the admin search feature.
-- Note: 'registrations' is a VIEW over 'registrations_base' (see migration 0008_soft_deletes),
-- so all indexes must be created on the base table directly.

-- Enable trigram extension if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN trigram indexes for ILIKE searches on key text columns
CREATE INDEX IF NOT EXISTS idx_registrations_base_full_name_trgm
  ON registrations_base USING GIN (full_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_registrations_base_email_trgm
  ON registrations_base USING GIN (email gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_registrations_base_phone_trgm
  ON registrations_base USING GIN (phone gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_registrations_base_qr_code_trgm
  ON registrations_base USING GIN (qr_code gin_trgm_ops);

-- Composite index for event-scoped queries with payment status filter
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_status
  ON registrations_base (event_id, payment_status);

-- Index for fast scanner QR lookups within an event
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_qr
  ON registrations_base (event_id, qr_code);

-- Partial index for checked_in dashboard counter (active registrations only)
CREATE INDEX IF NOT EXISTS idx_registrations_base_checked_in
  ON registrations_base (event_id) WHERE checked_in = true AND deleted_at IS NULL;
-- Migration 0011: Add performance indexes based on PostgreSQL audit
-- Avoids sequential scans on ON DELETE CASCADE for registrations
CREATE INDEX IF NOT EXISTS idx_scans_registration_id ON scans(registration_id);

-- Optimizes audit log filtering by event and ordering by timestamp (desc)
-- Eliminates in-memory sorts for dashboard pagination
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_timestamp ON audit_logs(event_id, timestamp DESC);
-- Migration 0012: Add composite index for dashboard pagination
-- Eliminates in-memory sorting for the most common query: 
-- SELECT * FROM registrations_base WHERE event_id = ? ORDER BY created_at DESC LIMIT ?
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_created_at ON registrations_base(event_id, created_at DESC);
-- Ãndice para FK de scans, previniendo full table scans en deletes de registrations
CREATE INDEX IF NOT EXISTS idx_scans_registration_id ON scans (registration_id);

-- Ãndice para FK de events_base, previniendo full table scans en queries por superadmin
CREATE INDEX IF NOT EXISTS idx_events_base_superadmin_id ON events_base (superadmin_id);

-- Ãndice compuesto para bÃºsqueda sÃºper rÃ¡pida de escÃ¡ner
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_id_qr_code ON registrations_base (event_id, qr_code);

-- Ãndice compuesto para idempotencia y checkout rÃ¡pido (evitando contenciÃ³n y secuencias en ON CONFLICT si existiera)
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_id_email ON registrations_base (event_id, email);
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
-- Drop the old constraint
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

-- Add the new constraint with 'owner'
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('superadmin', 'admin', 'staff', 'owner'));
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('superadmin', 'admin', 'staff', 'owner', 'saas_owner'));
CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Seed basic plans
INSERT INTO plans (name, limits, price) VALUES
('Starter', '{"events": 1, "attendees": 100, "staff": 3, "storage_mb": 50, "emails": 500, "qrs": 100, "api_calls": 1000, "marketplace_fee_percent": 8, "allows_free_events": false}', 0.00),
('Pro', '{"events": 3, "attendees": 500, "staff": 10, "storage_mb": 500, "emails": 5000, "qrs": 500, "api_calls": 10000, "marketplace_fee_percent": 5, "allows_free_events": true}', 49.00),
('Business', '{"events": 10, "attendees": 2000, "staff": 30, "storage_mb": 2000, "emails": 20000, "qrs": 2000, "api_calls": 50000, "marketplace_fee_percent": 3, "allows_free_events": true}', 149.00),
('Enterprise', '{"events": -1, "attendees": -1, "staff": -1, "storage_mb": -1, "emails": -1, "qrs": -1, "api_calls": -1, "marketplace_fee_percent": 0, "allows_free_events": true}', 499.00)
ON CONFLICT (name) DO NOTHING;

-- Add active_plan_id to organizations
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS active_plan_id UUID REFERENCES plans(id) ON DELETE SET NULL;

-- Assign Starter plan to all organizations that don't have a plan
DO $$
DECLARE
  starter_plan_id UUID;
BEGIN
  SELECT id INTO starter_plan_id FROM plans WHERE name = 'Starter' LIMIT 1;
  UPDATE organizations SET active_plan_id = starter_plan_id WHERE active_plan_id IS NULL;
END $$;

ALTER TABLE organizations ALTER COLUMN active_plan_id SET NOT NULL;

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMP NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMP NOT NULL DEFAULT (NOW() + INTERVAL '1 month'),
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_organization_id ON subscriptions(organization_id);

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  status VARCHAR(50) NOT NULL DEFAULT 'draft',
  invoice_url VARCHAR(500),
  paid_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoices_organization_id ON invoices(organization_id);

CREATE TABLE IF NOT EXISTS billing_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  billing_email VARCHAR(255),
  payment_method_id VARCHAR(255),
  tax_id VARCHAR(100),
  address JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start TIMESTAMP NOT NULL,
  period_end TIMESTAMP NOT NULL,
  events_count INT NOT NULL DEFAULT 0,
  attendees_count INT NOT NULL DEFAULT 0,
  staff_count INT NOT NULL DEFAULT 0,
  storage_used_mb DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  emails_sent INT NOT NULL DEFAULT 0,
  qrs_generated INT NOT NULL DEFAULT 0,
  api_calls INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usage_organization_id ON usage(organization_id);
CREATE INDEX IF NOT EXISTS idx_usage_period ON usage(period_start, period_end);

-- Enable RLS
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage ENABLE ROW LEVEL SECURITY;

-- Policies for plans (public read, superadmin write)
CREATE POLICY public_read_plans ON plans FOR SELECT USING (true);
CREATE POLICY superadmin_all_plans ON plans USING (current_setting('app.is_superadmin', TRUE) = '1');

-- Policies for subscriptions
CREATE POLICY tenant_isolation_subscriptions ON subscriptions USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for invoices
CREATE POLICY tenant_isolation_invoices ON invoices USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for billing_details
CREATE POLICY tenant_isolation_billing_details ON billing_details USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for usage
CREATE POLICY tenant_isolation_usage ON usage USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS description VARCHAR(255),
ADD COLUMN IF NOT EXISTS billing_period_start TIMESTAMP,
ADD COLUMN IF NOT EXISTS billing_period_end TIMESTAMP;

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  provider VARCHAR(50) NOT NULL, -- e.g., 'mercadopago', 'stripe', 'manual'
  provider_payment_id VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'success', 'failed', 'refunded'
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_organization_id ON payments(organization_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);

CREATE TABLE IF NOT EXISTS subscription_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  previous_plan_id UUID REFERENCES plans(id) ON DELETE SET NULL,
  new_plan_id UUID REFERENCES plans(id) ON DELETE SET NULL,
  change_type VARCHAR(50) NOT NULL, -- 'upgrade', 'downgrade', 'cancellation', 'renewal'
  prorated_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_history_org_id ON subscription_history(organization_id);

-- Enable RLS
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_history ENABLE ROW LEVEL SECURITY;

-- Policies for payments
CREATE POLICY tenant_isolation_payments ON payments USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for subscription_history
CREATE POLICY tenant_isolation_subscription_history ON subscription_history USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);
-- Add new columns
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS slug VARCHAR(255),
ADD COLUMN IF NOT EXISTS domain VARCHAR(255),
ADD COLUMN IF NOT EXISTS branding JSONB DEFAULT '{}'::jsonb;

-- Populate slug for existing organizations (simple normalization)
UPDATE organizations 
SET slug = LOWER(REGEXP_REPLACE(name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || SUBSTRING(id::text, 1, 8)
WHERE slug IS NULL;

-- Make slug unique
ALTER TABLE organizations ADD CONSTRAINT organizations_slug_key UNIQUE (slug);
ALTER TABLE organizations ADD CONSTRAINT organizations_domain_key UNIQUE (domain);

-- Create indexes for fast lookup
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organizations_domain ON organizations(domain);
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS email_settings JSONB DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  to_email VARCHAR(255) NOT NULL,
  subject VARCHAR(255),
  provider VARCHAR(50),
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  provider_message_id VARCHAR(255),
  error_message TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_logs_organization_id ON email_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_created_at ON email_logs(created_at DESC);

-- RLS for email_logs
ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_email_logs ON email_logs
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );
-- Add branding and custom domain columns to organizations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255) UNIQUE,
ADD COLUMN IF NOT EXISTS brand_color VARCHAR(50) DEFAULT '#000000',
ADD COLUMN IF NOT EXISTS logo_url VARCHAR(2048),
ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '{}'::jsonb;

-- Create an index for faster lookups by custom_domain (essential for the frontend proxy)
CREATE INDEX IF NOT EXISTS idx_organizations_custom_domain ON organizations(custom_domain);
-- Migration 0022: SaaS Performance Tuning
-- Creates missing B-Tree, UNIQUE and Composite indexes required for high-volume Multi-Tenant queries.

-- 1. UNIQUE Indexes for Tenant Resolution (domainTenantResolver.js)
-- Eliminates sequential scans during HTTP intercept, ensuring O(log N) lookup time for domain matching.
CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_custom_domain ON organizations(custom_domain);
CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);

-- 2. Indexes for RLS and Limits (checkLimits.js)
-- Events and Registrations tables are heavily queried by organization_id for quota counting.
CREATE INDEX IF NOT EXISTS idx_events_base_organization_id ON events_base(organization_id);
CREATE INDEX IF NOT EXISTS idx_registrations_base_org_id ON registrations_base(organization_id);

-- 3. Composite Indexes for Dashboards (metricsController.js & saasBillingController.js)
-- These prevent in-memory sorts (Sort nodes in EXPLAIN ANALYZE) by combining filtering and sorting in the B-Tree.
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_timestamp ON audit_logs(organization_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_email_logs_org_created_at ON email_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_org_created_at ON invoices(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_org_created_at ON payments(organization_id, created_at DESC);

-- 4. Partial / State Index for Active Staff Counting (checkLimits.js)
-- Optimized specifically for `SELECT COUNT(*) FROM staff WHERE organization_id = $1 AND status = 'active'`
CREATE INDEX IF NOT EXISTS idx_staff_org_status_active ON staff(organization_id) WHERE status = 'active';
-- Add 'password_reset' as a valid revocation reason so that sessions
-- invalidated on password change can be correctly logged in the DB.
ALTER TABLE auth_refresh_sessions
  DROP CONSTRAINT IF EXISTS auth_refresh_sessions_reason_check;

ALTER TABLE auth_refresh_sessions
  ADD CONSTRAINT auth_refresh_sessions_reason_check CHECK (
    revoked_reason IS NULL
    OR revoked_reason IN (
      'logout',
      'rotated',
      'reuse_detected',
      'expired',
      'manual_revocation',
      'password_reset'
    )
  );
ALTER TABLE organizations ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active';
ALTER TABLE organizations ADD COLUMN deleted_at TIMESTAMP NULL;
CREATE TABLE IF NOT EXISTS attendees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendees_email ON attendees (email);
-- 003_create_system_settings.sql

CREATE TABLE IF NOT EXISTS system_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Insert default rows so they exist and can be updated easily
INSERT INTO system_settings (key, value) VALUES 
('global_email', '{"enabled": false, "provider": "smtp", "credentials": {}, "from_email": ""}'::jsonb),
('global_billing', '{"enabled": false, "mercadopago_token": "", "marketplace_fee": 0}'::jsonb)
ON CONFLICT (key) DO NOTHING;
-- Add interval columns to plans
ALTER TABLE plans ADD COLUMN IF NOT EXISTS interval_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS interval_type VARCHAR(20) NOT NULL DEFAULT 'months';

-- Update Enterprise to be quarterly
UPDATE plans SET interval_count = 3 WHERE name = 'Enterprise';
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings FORCE ROW LEVEL SECURITY;

CREATE POLICY superadmin_only_system_settings ON system_settings
FOR ALL
USING (current_setting('app.is_superadmin', true) = '1');
ALTER TABLE attendees
  ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS attendee_refresh_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendee_id UUID NOT NULL REFERENCES attendees(id) ON DELETE CASCADE,
  family_id UUID NOT NULL,
  jti UUID NOT NULL UNIQUE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_ip VARCHAR(45),
  created_user_agent TEXT,
  last_used_at TIMESTAMPTZ,
  last_ip VARCHAR(45),
  last_user_agent TEXT,
  revoked_at TIMESTAMPTZ,
  revoked_reason VARCHAR(64),
  replaced_by_jti UUID,
  CONSTRAINT attendee_refresh_sessions_reason_check CHECK (
    revoked_reason IS NULL
    OR revoked_reason IN ('logout', 'rotated', 'reuse_detected', 'expired', 'manual_revocation')
  )
);

ALTER TABLE attendees
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_attendee_refresh_sessions_attendee_id ON attendee_refresh_sessions(attendee_id);
CREATE INDEX IF NOT EXISTS idx_attendee_refresh_sessions_family_id ON attendee_refresh_sessions(family_id);
CREATE INDEX IF NOT EXISTS idx_attendee_refresh_sessions_active ON attendee_refresh_sessions(attendee_id, revoked_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_attendee_refresh_sessions_token_hash ON attendee_refresh_sessions(token_hash);
CREATE TABLE IF NOT EXISTS ticket_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES registrations_base(id) ON DELETE CASCADE,
    from_email VARCHAR(255) NOT NULL,
    to_email VARCHAR(255) NOT NULL,
    token VARCHAR(500) NOT NULL UNIQUE,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    CONSTRAINT transfers_status_check CHECK (status IN ('pending', 'accepted', 'cancelled', 'expired'))
);

CREATE INDEX IF NOT EXISTS idx_ticket_transfers_token ON ticket_transfers (token);
CREATE INDEX IF NOT EXISTS idx_ticket_transfers_ticket_id ON ticket_transfers (ticket_id);
ALTER TABLE registrations_base
ADD COLUMN approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
ADD COLUMN approved_at TIMESTAMP;

CREATE OR REPLACE VIEW registrations AS
SELECT 
    id, event_id, full_name, email, phone, ticket_type, ticket_price, 
    payment_status, payment_id, qr_code, qr_image_url, checked_in, checked_in_at, 
    additional_data, notes, created_at, updated_at, paid_at, deleted_at, 
    organization_id, approved_by, approved_at
FROM registrations_base
WHERE deleted_at IS NULL;
-- Update the unique constraint on (event_id, email) to be a partial index
-- so deleted registrations do not prevent users from registering again.
ALTER TABLE registrations_base DROP CONSTRAINT IF EXISTS registrations_event_id_email_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_registration
ON registrations_base (event_id, email)
WHERE deleted_at IS NULL;
-- Drop the existing constraint
ALTER TABLE registrations_base 
  DROP CONSTRAINT IF EXISTS registrations_payment_status_check;

-- Add the updated constraint with all valid terminal states
ALTER TABLE registrations_base 
  ADD CONSTRAINT registrations_payment_status_check 
  CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'charged_back', 'cancelled'));
-- Create a B-Tree index on email to optimize attendee history lookups
-- Justification: attendeeProfileController.js calls getHistory and exportData 
-- querying `WHERE r.email = $1`. The existing index `idx_registrations_base_event_id_email` 
-- is inefficient for this since it filters without `event_id`. The existing GIN index 
-- `idx_registrations_base_email_trgm` is inefficient for exact match equalities.
CREATE INDEX IF NOT EXISTS idx_registrations_base_email_exact 
ON registrations_base (email);
-- Create materialized column for occupied spots
ALTER TABLE events_base ADD COLUMN IF NOT EXISTS occupied_spots INT NOT NULL DEFAULT 0;

-- Recreate view to include the new column
CREATE OR REPLACE VIEW events AS SELECT * FROM events_base WHERE deleted_at IS NULL;

-- Backfill existing counts
UPDATE events_base e
SET occupied_spots = (
    SELECT COUNT(id) 
    FROM registrations_base 
    WHERE event_id = e.id AND payment_status IN ('pending', 'paid') AND deleted_at IS NULL
);

-- Create trigger function
CREATE OR REPLACE FUNCTION update_event_occupied_spots()
RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'INSERT') THEN
        IF (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL) THEN
            UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
        END IF;
    ELSIF (TG_OP = 'UPDATE') THEN
        -- Check if it transitions to a valid occupied spot
        IF ((OLD.payment_status NOT IN ('pending', 'paid') OR OLD.deleted_at IS NOT NULL) AND 
            (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL)) THEN
            UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
        -- Check if it transitions out of a valid occupied spot
        ELSIF ((OLD.payment_status IN ('pending', 'paid') AND OLD.deleted_at IS NULL) AND 
               (NEW.payment_status NOT IN ('pending', 'paid') OR NEW.deleted_at IS NOT NULL)) THEN
            UPDATE events_base SET occupied_spots = occupied_spots - 1 WHERE id = NEW.event_id;
        END IF;
    ELSIF (TG_OP = 'DELETE') THEN
        IF (OLD.payment_status IN ('pending', 'paid') AND OLD.deleted_at IS NULL) THEN
            UPDATE events_base SET occupied_spots = occupied_spots - 1 WHERE id = OLD.event_id;
        END IF;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Create trigger on registrations_base
DROP TRIGGER IF EXISTS trg_update_event_occupied_spots ON registrations_base;
CREATE TRIGGER trg_update_event_occupied_spots
AFTER INSERT OR UPDATE OF payment_status, deleted_at OR DELETE
ON registrations_base
FOR EACH ROW
EXECUTE FUNCTION update_event_occupied_spots();
ALTER TABLE billing_details
ADD COLUMN IF NOT EXISTS mp_access_token VARCHAR(255),
ADD COLUMN IF NOT EXISTS mp_refresh_token VARCHAR(255),
ADD COLUMN IF NOT EXISTS mp_public_key VARCHAR(255),
ADD COLUMN IF NOT EXISTS mp_user_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS mp_expires_at TIMESTAMP;
CREATE TABLE IF NOT EXISTS event_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  discount_type VARCHAR(20) NOT NULL,
  discount_value DECIMAL(10,2) NOT NULL,
  usage_limit INTEGER,
  times_used INTEGER NOT NULL DEFAULT 0,
  valid_from TIMESTAMP,
  valid_until TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT discount_type_check CHECK (discount_type IN ('percentage', 'fixed')),
  CONSTRAINT discount_value_check CHECK (discount_value > 0),
  UNIQUE(event_id, code)
);

CREATE INDEX IF NOT EXISTS idx_event_coupons_event_id ON event_coupons(event_id);
CREATE INDEX IF NOT EXISTS idx_event_coupons_code ON event_coupons(code);
-- Wallets (1 per attendee per event)
CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendee_id UUID NOT NULL REFERENCES attendees(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
    balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    currency VARCHAR(3) NOT NULL DEFAULT 'ARS',
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, BLOCKED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(attendee_id, event_id)
);

-- Wallet Transactions (History of top-ups and spends)
CREATE TABLE IF NOT EXISTS wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- TOPUP, SPEND, REFUND, ADJUSTMENT
    amount DECIMAL(12, 2) NOT NULL,
    description TEXT,
    reference_id VARCHAR(255), -- For MercadoPago Payment ID or POS transaction ID
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Vendors (Food trucks, merchants)
CREATE TABLE IF NOT EXISTS vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- The staff user operating the vendor account
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Vendor Sales (Link between wallet spends and vendors)
CREATE TABLE IF NOT EXISTS vendor_sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    wallet_transaction_id UUID NOT NULL REFERENCES wallet_transactions(id) ON DELETE CASCADE,
    amount DECIMAL(12, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_wallets_attendee_event ON wallets(attendee_id, event_id);
CREATE INDEX IF NOT EXISTS idx_wallet_txs_wallet ON wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_vendors_event ON vendors(event_id);
CREATE INDEX IF NOT EXISTS idx_vendors_user ON vendors(user_id);
CREATE INDEX IF NOT EXISTS idx_vendor_sales_vendor ON vendor_sales(vendor_id);
CREATE TABLE IF NOT EXISTS magic_link_tokens (
    jti UUID PRIMARY KEY,
    used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- Index for cleaning up expired tokens easily
CREATE INDEX IF NOT EXISTS idx_magic_link_tokens_expires_at ON magic_link_tokens(expires_at);
