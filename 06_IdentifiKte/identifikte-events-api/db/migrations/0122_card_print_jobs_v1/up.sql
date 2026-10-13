CREATE TABLE card_print_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  template_id UUID NOT NULL,
  template_version_id UUID NOT NULL,
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  idempotency_key UUID NOT NULL,
  request_fingerprint CHAR(64) NOT NULL CHECK (request_fingerprint ~ '^[a-f0-9]{64}$'),
  status VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT','PREPARING','READY','COMPLETED','FAILED','EXPIRED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  failure_code VARCHAR(48),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  CONSTRAINT card_print_jobs_id_org_unique UNIQUE (id, organization_id),
  CONSTRAINT card_print_jobs_idempotency_unique UNIQUE (organization_id, idempotency_key),
  CONSTRAINT card_print_jobs_template_org_fk FOREIGN KEY (template_id, organization_id)
    REFERENCES card_templates(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT card_print_jobs_version_fk FOREIGN KEY (template_version_id, template_id, organization_id)
    REFERENCES card_template_versions(id, template_id, organization_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX participant_credentials_id_org_unique
  ON participant_credentials(id, organization_id);

CREATE TABLE card_print_job_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  job_id UUID NOT NULL,
  participant_profile_id UUID NOT NULL,
  participant_card_id UUID,
  operation VARCHAR(16) NOT NULL CHECK (operation IN ('ISSUE','REPLACE','BLOCKED')),
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','ISSUED','REPLACED','READY','FAILED','BLOCKED','COMPLETED','EXPIRED')),
  credential_id UUID,
  error_code VARCHAR(48),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT card_print_job_items_id_org_unique UNIQUE (id, organization_id),
  CONSTRAINT card_print_job_items_job_profile_unique UNIQUE (job_id, participant_profile_id),
  CONSTRAINT card_print_job_items_job_org_fk FOREIGN KEY (job_id, organization_id)
    REFERENCES card_print_jobs(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT card_print_job_items_profile_org_fk FOREIGN KEY (participant_profile_id, organization_id)
    REFERENCES organization_participant_profiles(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT card_print_job_items_card_org_fk FOREIGN KEY (participant_card_id, organization_id)
    REFERENCES participant_cards(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT card_print_job_items_credential_org_fk FOREIGN KEY (credential_id, organization_id)
    REFERENCES participant_credentials(id, organization_id) ON DELETE RESTRICT
);

CREATE TABLE card_print_job_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  job_id UUID NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  action VARCHAR(32) NOT NULL CHECK (action IN ('EXPIRED')),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata)='object'),
  CONSTRAINT card_print_job_history_job_org_fk FOREIGN KEY (job_id,organization_id)
    REFERENCES card_print_jobs(id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX card_print_job_history_order_idx ON card_print_job_history(organization_id,job_id,occurred_at DESC);
ALTER TABLE card_print_job_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_print_job_history FORCE ROW LEVEL SECURITY;
CREATE POLICY card_print_job_history_tenant ON card_print_job_history
  USING (current_setting('app.is_superadmin',TRUE)='1' OR organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid)
  WITH CHECK (current_setting('app.is_superadmin',TRUE)='1' OR organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid);
CREATE OR REPLACE FUNCTION reject_card_print_job_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'card print job history is append-only'; END;
$$;
CREATE TRIGGER card_print_job_history_append_only
  BEFORE UPDATE OR DELETE ON card_print_job_history FOR EACH ROW EXECUTE FUNCTION reject_card_print_job_history_mutation();

-- This table is the only persistent location for print-job QR material.
-- Payloads are AES-256-GCM ciphertext; the key is supplied outside PostgreSQL.
CREATE TABLE card_print_job_vault (
  item_id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  job_id UUID NOT NULL,
  credential_id UUID NOT NULL,
  key_version SMALLINT NOT NULL DEFAULT 1 CHECK (key_version = 1),
  nonce BYTEA NOT NULL CHECK (octet_length(nonce) = 12),
  ciphertext BYTEA NOT NULL CHECK (octet_length(ciphertext) BETWEEN 1 AND 512),
  auth_tag BYTEA NOT NULL CHECK (octet_length(auth_tag) = 16),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT card_print_job_vault_item_org_fk FOREIGN KEY (item_id, organization_id)
    REFERENCES card_print_job_items(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT card_print_job_vault_job_org_fk FOREIGN KEY (job_id, organization_id)
    REFERENCES card_print_jobs(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT card_print_job_vault_credential_org_fk FOREIGN KEY (credential_id, organization_id)
    REFERENCES participant_credentials(id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX card_print_jobs_tenant_created_idx ON card_print_jobs(organization_id, created_at DESC);
CREATE INDEX card_print_job_items_job_order_idx ON card_print_job_items(organization_id, job_id, created_at, id);
CREATE INDEX card_print_job_vault_expiry_idx ON card_print_job_vault(expires_at);
CREATE UNIQUE INDEX card_print_job_one_open_profile_idx ON card_print_job_items(organization_id, participant_profile_id)
  WHERE status IN ('PENDING','ISSUED','REPLACED','READY','FAILED');

DO $$ DECLARE table_name TEXT; BEGIN
  FOREACH table_name IN ARRAY ARRAY['card_print_jobs','card_print_job_items','card_print_job_vault'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('CREATE POLICY %I ON %I USING (current_setting(''app.is_superadmin'', TRUE) = ''1'' OR organization_id = NULLIF(current_setting(''app.current_org_id'', TRUE), '''')::uuid) WITH CHECK (current_setting(''app.is_superadmin'', TRUE) = ''1'' OR organization_id = NULLIF(current_setting(''app.current_org_id'', TRUE), '''')::uuid)', table_name || '_tenant', table_name);
  END LOOP;
END $$;
