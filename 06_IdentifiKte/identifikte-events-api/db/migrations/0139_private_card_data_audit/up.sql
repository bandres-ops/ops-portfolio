CREATE TABLE participant_card_data_audits (
 id UUID PRIMARY KEY,
 organization_id UUID NOT NULL,
 participant_profile_id UUID NOT NULL,
 actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 actor_role VARCHAR(50) NOT NULL,
 fields JSONB NOT NULL CHECK(jsonb_typeof(fields)='array' AND jsonb_array_length(fields) BETWEEN 1 AND 5
  AND fields <@ '["full_name","document_number","emergency_contact_name","emergency_contact_phone","credential_role"]'::jsonb),
 encrypted_changes TEXT NOT NULL CHECK(encrypted_changes LIKE 'idkenc:%'),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(id,organization_id),
 FOREIGN KEY(participant_profile_id,organization_id) REFERENCES organization_participant_profiles(id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX participant_card_data_audits_profile ON participant_card_data_audits(organization_id,participant_profile_id,occurred_at DESC,id);
CREATE TABLE participant_card_data_audit_access (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id UUID NOT NULL,
 change_id UUID NOT NULL,
 actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 purpose VARCHAR(50) NOT NULL CHECK(purpose IN ('verify_correction','resolve_identity_conflict','respond_to_participant')),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(change_id,organization_id) REFERENCES participant_card_data_audits(id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX participant_card_data_audit_access_change ON participant_card_data_audit_access(organization_id,change_id,occurred_at DESC);
CREATE OR REPLACE FUNCTION reject_private_card_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'private card audit is append-only'; END;
$$;
CREATE TRIGGER participant_card_data_audits_immutable BEFORE UPDATE OR DELETE ON participant_card_data_audits
 FOR EACH ROW EXECUTE FUNCTION reject_private_card_audit_mutation();
CREATE TRIGGER participant_card_data_audit_access_immutable BEFORE UPDATE OR DELETE ON participant_card_data_audit_access
 FOR EACH ROW EXECUTE FUNCTION reject_private_card_audit_mutation();
ALTER TABLE participant_card_data_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_card_data_audits FORCE ROW LEVEL SECURITY;
CREATE POLICY private_card_audits_tenant ON participant_card_data_audits
 USING(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
ALTER TABLE participant_card_data_audit_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_card_data_audit_access FORCE ROW LEVEL SECURITY;
CREATE POLICY private_card_audit_access_tenant ON participant_card_data_audit_access
 USING(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
-- Historical before/after values were not recorded and cannot be reconstructed.
