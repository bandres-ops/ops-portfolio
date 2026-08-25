CREATE TABLE IF NOT EXISTS stored_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    event_id UUID REFERENCES events_base(id) ON DELETE SET NULL,
    registration_id UUID REFERENCES registrations_base(id) ON DELETE SET NULL,
    attendee_id UUID REFERENCES attendees(id) ON DELETE SET NULL,
    storage_provider VARCHAR(20) NOT NULL,
    object_key TEXT NOT NULL,
    classification VARCHAR(32) NOT NULL DEFAULT 'ORGANIZATION_PRIVATE',
    mime_type VARCHAR(150) NOT NULL,
    size_bytes BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT stored_files_classification_check CHECK (
      classification IN ('PUBLIC_ASSET', 'ORGANIZATION_PRIVATE', 'ATTENDEE_PRIVATE', 'SENSITIVE_PRIVATE')
    ),
    CONSTRAINT stored_files_size_check CHECK (size_bytes >= 0),
    CONSTRAINT stored_files_provider_key_unique UNIQUE (storage_provider, object_key)
);

CREATE INDEX IF NOT EXISTS idx_stored_files_organization ON stored_files(organization_id);
CREATE INDEX IF NOT EXISTS idx_stored_files_event ON stored_files(event_id);
CREATE INDEX IF NOT EXISTS idx_stored_files_registration ON stored_files(registration_id);
CREATE INDEX IF NOT EXISTS idx_stored_files_attendee ON stored_files(attendee_id);
CREATE INDEX IF NOT EXISTS idx_stored_files_classification ON stored_files(classification);

ALTER TABLE stored_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE stored_files FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_stored_files ON stored_files;
CREATE POLICY tenant_isolation_stored_files ON stored_files
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );
