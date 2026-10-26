CREATE TABLE IF NOT EXISTS mercadopago_fee_report_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  file_sha256 CHAR(64) NOT NULL,
  format VARCHAR(40) NOT NULL,
  total_rows INTEGER NOT NULL CHECK (total_rows >= 0),
  matched_rows INTEGER NOT NULL DEFAULT 0 CHECK (matched_rows >= 0),
  pending_rows INTEGER NOT NULL DEFAULT 0 CHECK (pending_rows >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT mp_fee_report_import_org_file_unique UNIQUE (organization_id, file_sha256)
);

CREATE TABLE IF NOT EXISTS mercadopago_fee_report_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  import_id UUID NOT NULL REFERENCES mercadopago_fee_report_imports(id) ON DELETE CASCADE,
  movement_hash CHAR(64) NOT NULL,
  payload_hash CHAR(64) NOT NULL,
  provider_payment_id VARCHAR(255),
  external_reference VARCHAR(255),
  seller_user_id VARCHAR(255) NOT NULL,
  transaction_type VARCHAR(40) NOT NULL,
  transaction_amount NUMERIC(18,2) NOT NULL,
  transaction_currency VARCHAR(10) NOT NULL,
  transaction_date TIMESTAMPTZ NOT NULL,
  settlement_net_amount NUMERIC(18,2),
  settlement_currency VARCHAR(10),
  settlement_date TIMESTAMPTZ,
  marketplace_fee_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  registration_id UUID REFERENCES registrations_base(id) ON DELETE SET NULL,
  match_status VARCHAR(24) NOT NULL,
  match_reason VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT mp_fee_report_movement_status_check CHECK (match_status IN ('matched','pending','duplicate','unsupported','superseded'))
);

CREATE INDEX IF NOT EXISTS idx_mp_fee_report_registration
  ON mercadopago_fee_report_movements (organization_id, registration_id, transaction_date DESC)
  WHERE match_status='matched';
CREATE INDEX IF NOT EXISTS idx_mp_fee_report_import_created
  ON mercadopago_fee_report_imports (organization_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mp_fee_report_confirmed_identity
  ON mercadopago_fee_report_movements (organization_id, movement_hash) WHERE match_status='matched';

ALTER TABLE mercadopago_fee_report_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE mercadopago_fee_report_imports FORCE ROW LEVEL SECURITY;
CREATE POLICY mp_fee_report_import_org_isolation ON mercadopago_fee_report_imports
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE)='1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE)='1');
ALTER TABLE mercadopago_fee_report_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE mercadopago_fee_report_movements FORCE ROW LEVEL SECURITY;
CREATE POLICY mp_fee_report_movement_org_isolation ON mercadopago_fee_report_movements
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE)='1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE)='1');
