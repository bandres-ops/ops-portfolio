CREATE TABLE participant_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  participant_profile_id UUID NOT NULL,
  credential_type VARCHAR(24) NOT NULL DEFAULT 'physical',
  token_hash CHAR(64) NOT NULL UNIQUE,
  status VARCHAR(16) NOT NULL DEFAULT 'active',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issued_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  revoke_reason VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT participant_credentials_type_check
    CHECK (credential_type IN ('physical', 'digital')),
  CONSTRAINT participant_credentials_status_check
    CHECK (status IN ('active', 'revoked')),
  CONSTRAINT participant_credentials_revocation_consistency_check
    CHECK (
      (status = 'active' AND revoked_at IS NULL AND revoked_by IS NULL)
      OR (status = 'revoked' AND revoked_at IS NOT NULL AND revoked_by IS NOT NULL)
    ),
  CONSTRAINT participant_credentials_profile_org_fk
    FOREIGN KEY (participant_profile_id, organization_id)
    REFERENCES organization_participant_profiles (id, organization_id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX participant_credentials_one_active_physical_per_profile
  ON participant_credentials (organization_id, participant_profile_id)
  WHERE credential_type = 'physical' AND status = 'active';

CREATE INDEX participant_credentials_profile_history_idx
  ON participant_credentials (organization_id, participant_profile_id, issued_at DESC);

ALTER TABLE participant_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_credentials FORCE ROW LEVEL SECURITY;

CREATE POLICY participant_credentials_tenant_select ON participant_credentials
  FOR SELECT
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY participant_credentials_tenant_insert ON participant_credentials
  FOR INSERT
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY participant_credentials_tenant_update ON participant_credentials
  FOR UPDATE
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );
