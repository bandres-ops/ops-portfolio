CREATE TABLE card_print_documents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id UUID NOT NULL,
 job_id UUID NOT NULL,
 sequence INTEGER NOT NULL CHECK(sequence>0),
 pdf_sha256 CHAR(64) NOT NULL CHECK(pdf_sha256 ~ '^[a-f0-9]{64}$'),
 byte_size INTEGER NOT NULL CHECK(byte_size>0),
 page_count INTEGER NOT NULL CHECK(page_count BETWEEN 1 AND 50),
 has_back BOOLEAN NOT NULL,
 generated_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(id,organization_id),
 UNIQUE(job_id,sequence),
 FOREIGN KEY(job_id,organization_id) REFERENCES card_print_jobs(id,organization_id) ON DELETE RESTRICT
);
CREATE TABLE card_print_document_entries (
 document_id UUID NOT NULL,
 organization_id UUID NOT NULL,
 item_id UUID NOT NULL,
 participant_profile_id UUID NOT NULL,
 credential_id UUID NOT NULL,
 position INTEGER NOT NULL CHECK(position BETWEEN 1 AND 25),
 full_name VARCHAR(255) NOT NULL,
 document_number VARCHAR(40) NOT NULL DEFAULT '',
 document_normalized TEXT NOT NULL DEFAULT '',
 card_number VARCHAR(40) NOT NULL,
 data_revision TEXT NOT NULL DEFAULT '',
 front_page INTEGER NOT NULL CHECK(front_page BETWEEN 1 AND 50),
 back_page INTEGER CHECK(back_page BETWEEN 2 AND 50 AND back_page=front_page+1),
 PRIMARY KEY(document_id,position),
 UNIQUE(document_id,item_id),
 FOREIGN KEY(document_id,organization_id) REFERENCES card_print_documents(id,organization_id) ON DELETE RESTRICT,
 FOREIGN KEY(item_id,organization_id) REFERENCES card_print_job_items(id,organization_id) ON DELETE RESTRICT,
 FOREIGN KEY(participant_profile_id,organization_id) REFERENCES organization_participant_profiles(id,organization_id) ON DELETE RESTRICT,
 FOREIGN KEY(credential_id,organization_id) REFERENCES participant_credentials(id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX card_print_documents_job ON card_print_documents(organization_id,job_id,sequence DESC);
CREATE INDEX card_print_document_entries_person ON card_print_document_entries(organization_id,participant_profile_id,document_id);
CREATE OR REPLACE FUNCTION reject_card_print_document_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'card print document index is append-only'; END;
$$;
CREATE TRIGGER card_print_documents_immutable BEFORE UPDATE OR DELETE ON card_print_documents
 FOR EACH ROW EXECUTE FUNCTION reject_card_print_document_mutation();
CREATE TRIGGER card_print_document_entries_immutable BEFORE UPDATE OR DELETE ON card_print_document_entries
 FOR EACH ROW EXECUTE FUNCTION reject_card_print_document_mutation();
ALTER TABLE card_print_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_print_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY card_print_documents_tenant ON card_print_documents
 USING(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
ALTER TABLE card_print_document_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_print_document_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY card_print_document_entries_tenant ON card_print_document_entries
 USING(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
 WITH CHECK(organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
-- No historical page numbers are invented: earlier PDFs were not indexed.
