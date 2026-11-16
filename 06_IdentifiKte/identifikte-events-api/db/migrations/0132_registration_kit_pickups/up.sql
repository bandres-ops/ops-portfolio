CREATE UNIQUE INDEX participant_cards_kit_scope ON participant_cards(id, organization_id, participant_profile_id);
CREATE UNIQUE INDEX participant_credentials_kit_scope ON participant_credentials(id, organization_id, participant_profile_id);

CREATE TABLE registration_kit_pickups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  event_id UUID NOT NULL,
  registration_id UUID NOT NULL,
  participant_profile_id UUID NOT NULL,
  card_id UUID NOT NULL,
  credential_id UUID NOT NULL,
  delivered_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, event_id, registration_id),
  FOREIGN KEY (registration_id, organization_id, event_id)
    REFERENCES registrations_base(id, organization_id, event_id) ON DELETE RESTRICT,
  FOREIGN KEY (card_id, organization_id, participant_profile_id)
    REFERENCES participant_cards(id, organization_id, participant_profile_id) ON DELETE RESTRICT,
  FOREIGN KEY (credential_id, organization_id, participant_profile_id)
    REFERENCES participant_credentials(id, organization_id, participant_profile_id) ON DELETE RESTRICT
);
ALTER TABLE registration_kit_pickups ENABLE ROW LEVEL SECURITY;
ALTER TABLE registration_kit_pickups FORCE ROW LEVEL SECURITY;
CREATE POLICY registration_kit_pickups_tenant_select ON registration_kit_pickups FOR SELECT
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY registration_kit_pickups_tenant_insert ON registration_kit_pickups FOR INSERT
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE OR REPLACE FUNCTION reject_kit_pickup_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'registration_kit_pickups is append-only';
END;
$$;
CREATE TRIGGER registration_kit_pickups_append_only BEFORE UPDATE OR DELETE ON registration_kit_pickups
  FOR EACH ROW EXECUTE FUNCTION reject_kit_pickup_mutation();
