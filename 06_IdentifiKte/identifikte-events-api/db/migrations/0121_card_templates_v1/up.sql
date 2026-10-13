CREATE TABLE card_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name VARCHAR(120) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')),
  draft_layout JSONB NOT NULL,
  active_version_id UUID,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT card_templates_id_org_unique UNIQUE (id, organization_id),
  CONSTRAINT card_templates_name_org_unique UNIQUE (organization_id, name)
);

CREATE TABLE card_template_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  template_id UUID NOT NULL,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  width_mm NUMERIC(7,2) NOT NULL CHECK (width_mm BETWEEN 30 AND 300),
  height_mm NUMERIC(7,2) NOT NULL CHECK (height_mm BETWEEN 30 AND 300),
  orientation VARCHAR(10) NOT NULL CHECK (orientation IN ('LANDSCAPE', 'PORTRAIT')),
  bleed_mm NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (bleed_mm BETWEEN 0 AND 10),
  safe_margin_mm NUMERIC(5,2) NOT NULL DEFAULT 3 CHECK (safe_margin_mm BETWEEN 0 AND 30),
  front_layout JSONB NOT NULL,
  back_layout JSONB,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT card_template_versions_template_org_fk FOREIGN KEY (template_id, organization_id)
    REFERENCES card_templates(id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT card_template_versions_number_unique UNIQUE (template_id, version_number),
  CONSTRAINT card_template_versions_id_template_org_unique UNIQUE (id, template_id, organization_id),
  CONSTRAINT card_template_versions_safe_area_check CHECK (safe_margin_mm * 2 < LEAST(width_mm, height_mm))
);

ALTER TABLE card_templates ADD CONSTRAINT card_templates_active_version_fk
  FOREIGN KEY (active_version_id, id, organization_id)
  REFERENCES card_template_versions(id, template_id, organization_id) ON DELETE RESTRICT;

CREATE INDEX card_templates_tenant_updated_idx ON card_templates(organization_id, updated_at DESC, id);
CREATE INDEX card_template_versions_history_idx ON card_template_versions(organization_id, template_id, version_number DESC);

ALTER TABLE card_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE card_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_template_versions FORCE ROW LEVEL SECURITY;

CREATE POLICY card_templates_tenant ON card_templates
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY card_template_versions_tenant ON card_template_versions
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);

CREATE OR REPLACE FUNCTION reject_card_template_version_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'published card template versions are immutable';
END;
$$;
CREATE TRIGGER card_template_versions_immutable
  BEFORE UPDATE OR DELETE ON card_template_versions
  FOR EACH ROW EXECUTE FUNCTION reject_card_template_version_mutation();
