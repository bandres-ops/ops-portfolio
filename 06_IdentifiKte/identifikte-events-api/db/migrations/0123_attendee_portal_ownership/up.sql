CREATE TABLE attendee_identity_link_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendee_id UUID NOT NULL REFERENCES attendees(id) ON DELETE RESTRICT,
  participant_identity_id UUID NOT NULL REFERENCES participant_identities(id) ON DELETE RESTRICT,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX attendee_identity_link_challenge_owner_idx
  ON attendee_identity_link_challenges(attendee_id, created_at DESC);

ALTER TABLE attendee_identity_link_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendee_identity_link_challenges FORCE ROW LEVEL SECURITY;
CREATE POLICY attendee_identity_link_challenges_owner ON attendee_identity_link_challenges
  USING (attendee_id = NULLIF(current_setting('app.current_attendee_id', TRUE), '')::uuid)
  WITH CHECK (attendee_id = NULLIF(current_setting('app.current_attendee_id', TRUE), '')::uuid);

CREATE TABLE attendee_identity_link_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendee_id UUID NOT NULL REFERENCES attendees(id) ON DELETE RESTRICT,
  participant_identity_id UUID REFERENCES participant_identities(id) ON DELETE SET NULL,
  action_code VARCHAR(32) NOT NULL CHECK (action_code IN ('REQUESTED', 'VERIFIED', 'CONFLICT', 'EXPIRED', 'FAILED', 'UNLINKED')),
  reason_code VARCHAR(48),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX attendee_identity_link_audit_owner_idx
  ON attendee_identity_link_audit(attendee_id, created_at DESC);

ALTER TABLE attendee_identity_link_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendee_identity_link_audit FORCE ROW LEVEL SECURITY;
CREATE POLICY attendee_identity_link_audit_owner ON attendee_identity_link_audit
  USING (attendee_id = NULLIF(current_setting('app.current_attendee_id', TRUE), '')::uuid)
  WITH CHECK (attendee_id = NULLIF(current_setting('app.current_attendee_id', TRUE), '')::uuid);

CREATE POLICY participant_identities_attendee_select ON participant_identities
  FOR SELECT USING (
    attendee_id = NULLIF(current_setting('app.current_attendee_id', TRUE), '')::uuid
  );

CREATE POLICY participant_identities_attendee_unlink ON participant_identities
  FOR UPDATE USING (attendee_id = NULLIF(current_setting('app.current_attendee_id', TRUE), '')::uuid)
  WITH CHECK (attendee_id IS NULL);

CREATE POLICY organization_participant_profiles_attendee_select ON organization_participant_profiles
  FOR SELECT USING (
    participant_identity_id = ANY(NULLIF(current_setting('app.attendee_identity_ids', TRUE), '')::uuid[])
  );

CREATE POLICY registrations_attendee_owned_select ON registrations_base
  FOR SELECT USING (
    participant_profile_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM organization_participant_profiles p
      JOIN participant_identities i ON i.id = p.participant_identity_id
      WHERE p.id = registrations_base.participant_profile_id
        AND p.organization_id = registrations_base.organization_id
        AND i.attendee_id = NULLIF(current_setting('app.current_attendee_id', TRUE), '')::uuid
    )
  );
