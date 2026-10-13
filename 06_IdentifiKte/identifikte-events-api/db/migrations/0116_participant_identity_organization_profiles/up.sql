CREATE TABLE participant_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_in_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  attendee_id UUID UNIQUE REFERENCES attendees(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE organization_participant_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  participant_identity_id UUID NOT NULL REFERENCES participant_identities(id) ON DELETE RESTRICT,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(80),
  profile_data JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(profile_data) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT organization_participant_profiles_org_identity_unique UNIQUE (organization_id, participant_identity_id),
  CONSTRAINT organization_participant_profiles_id_org_unique UNIQUE (id, organization_id)
);

CREATE INDEX organization_participant_profiles_org_email_idx
  ON organization_participant_profiles (organization_id, lower(email))
  WHERE email IS NOT NULL;
CREATE INDEX organization_participant_profiles_org_phone_idx
  ON organization_participant_profiles (organization_id, phone)
  WHERE phone IS NOT NULL;

ALTER TABLE participant_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_identities FORCE ROW LEVEL SECURITY;
ALTER TABLE organization_participant_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_participant_profiles FORCE ROW LEVEL SECURITY;

CREATE POLICY participant_identities_tenant_select ON participant_identities
  FOR SELECT
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR created_in_organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
    OR EXISTS (
      SELECT 1
      FROM organization_participant_profiles p
      WHERE p.participant_identity_id = participant_identities.id
        AND p.organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
    )
  );

CREATE POLICY participant_identities_tenant_insert ON participant_identities
  FOR INSERT
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR created_in_organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY participant_identities_tenant_update ON participant_identities
  FOR UPDATE
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR created_in_organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR created_in_organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY organization_participant_profiles_tenant_select ON organization_participant_profiles
  FOR SELECT
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY organization_participant_profiles_tenant_insert ON organization_participant_profiles
  FOR INSERT
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

CREATE POLICY organization_participant_profiles_tenant_update ON organization_participant_profiles
  FOR UPDATE
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

ALTER TABLE registrations_base
  ADD COLUMN participant_profile_id UUID;

ALTER TABLE registrations_base
  ADD CONSTRAINT registrations_participant_profile_org_fk
  FOREIGN KEY (participant_profile_id, organization_id)
  REFERENCES organization_participant_profiles (id, organization_id)
  ON DELETE RESTRICT;

CREATE OR REPLACE VIEW registrations AS
SELECT
  id, event_id, full_name, email, phone, ticket_type, ticket_price,
  payment_status, payment_id, qr_code, qr_image_url, checked_in, checked_in_at,
  additional_data, notes, created_at, updated_at, paid_at, deleted_at,
  organization_id, approved_by, approved_at, identifikte_fee_percent,
  currency, base_amount, identifikte_fee_amount, buyer_total,
  payment_provider, provider_payment_id, provider_preference_id,
  payment_approved_at, money_release_date, settlement_status, processor_fee,
  registration_source, payment_method, manual_reason, manual_created_by, manual_created_at,
  participant_profile_id
FROM registrations_base
WHERE deleted_at IS NULL;
