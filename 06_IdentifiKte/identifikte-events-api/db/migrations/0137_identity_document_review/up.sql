CREATE TABLE participant_identity_reviews (
 organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 evidence_hash VARCHAR(64) NOT NULL CHECK (evidence_hash ~ '^[a-f0-9]{64}$'),
 reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 1000),
 reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY(organization_id,evidence_hash)
);
CREATE TABLE registration_document_corrections (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 registration_id UUID NOT NULL REFERENCES registrations_base(id) ON DELETE RESTRICT,
 actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
 previous_value VARCHAR(40) NOT NULL,
 new_value VARCHAR(40) NOT NULL,
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 1000),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX registration_document_corrections_registration ON registration_document_corrections(organization_id,registration_id,occurred_at);
ALTER TABLE participant_identity_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_identity_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY identity_reviews_tenant ON participant_identity_reviews
 USING (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
ALTER TABLE registration_document_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE registration_document_corrections FORCE ROW LEVEL SECURITY;
CREATE POLICY document_corrections_tenant ON registration_document_corrections
 USING (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
