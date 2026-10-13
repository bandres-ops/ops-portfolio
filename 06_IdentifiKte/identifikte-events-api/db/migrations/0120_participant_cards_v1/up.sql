CREATE TABLE organization_card_counters (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE RESTRICT,
  next_number BIGINT NOT NULL DEFAULT 1 CHECK (next_number > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE participant_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  participant_profile_id UUID NOT NULL,
  card_number BIGINT NOT NULL CHECK (card_number > 0),
  operational_status VARCHAR(16) NOT NULL DEFAULT 'ISSUED'
    CHECK (operational_status IN ('ISSUED', 'DELIVERED', 'CANCELLED')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issued_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  delivered_at TIMESTAMPTZ,
  delivered_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT participant_cards_profile_org_fk FOREIGN KEY (participant_profile_id, organization_id)
    REFERENCES organization_participant_profiles(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT participant_cards_id_org_unique UNIQUE (id, organization_id),
  CONSTRAINT participant_cards_one_per_profile UNIQUE (organization_id, participant_profile_id),
  CONSTRAINT participant_cards_number_unique UNIQUE (organization_id, card_number),
  CONSTRAINT participant_cards_delivery_consistency CHECK (
    (operational_status = 'DELIVERED' AND delivered_at IS NOT NULL AND delivered_by IS NOT NULL)
    OR (operational_status <> 'DELIVERED')
  )
);

CREATE TABLE participant_card_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id UUID NOT NULL,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  action VARCHAR(16) NOT NULL CHECK (action IN ('ISSUED', 'PRINTED', 'DELIVERED', 'REPRINTED', 'REPLACED', 'REVOKED', 'CANCELLED')),
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  CONSTRAINT participant_card_history_card_org_fk FOREIGN KEY (card_id, organization_id)
    REFERENCES participant_cards(id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX participant_cards_profile_idx ON participant_cards(organization_id, participant_profile_id);
CREATE INDEX participant_card_history_order_idx ON participant_card_history(organization_id, card_id, occurred_at DESC, id DESC);

ALTER TABLE organization_card_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_card_counters FORCE ROW LEVEL SECURITY;
ALTER TABLE participant_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_cards FORCE ROW LEVEL SECURITY;
ALTER TABLE participant_card_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_card_history FORCE ROW LEVEL SECURITY;

CREATE POLICY organization_card_counters_tenant ON organization_card_counters
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY participant_cards_tenant ON participant_cards
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY participant_card_history_tenant_select ON participant_card_history
  FOR SELECT USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY participant_card_history_tenant_insert ON participant_card_history
  FOR INSERT WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);

CREATE OR REPLACE FUNCTION reject_participant_card_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'participant_card_history is append-only';
END;
$$;
CREATE TRIGGER participant_card_history_append_only
  BEFORE UPDATE OR DELETE ON participant_card_history
  FOR EACH ROW EXECUTE FUNCTION reject_participant_card_history_mutation();
