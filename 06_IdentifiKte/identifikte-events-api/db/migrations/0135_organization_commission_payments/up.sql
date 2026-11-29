CREATE TABLE organization_commission_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  currency VARCHAR(3) NOT NULL CHECK (currency IN ('ARS','USD','EUR','MXN','CLP','COP')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 9007199254740991),
  method VARCHAR(20) NOT NULL CHECK (method IN ('bank_transfer','cash')),
  reference VARCHAR(120) NOT NULL CHECK (length(trim(reference)) > 0),
  paid_at TIMESTAMPTZ NOT NULL,
  note VARCHAR(1000) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'reported' CHECK (status IN ('reported','confirmed','rejected','reversed')),
  receipt_file_id UUID REFERENCES stored_files(id) ON DELETE RESTRICT,
  receipt_name VARCHAR(255),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  decision_reason VARCHAR(1000),
  idempotency_key VARCHAR(120) NOT NULL,
  request_fingerprint VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id,idempotency_key),
  UNIQUE (id,organization_id),
  CHECK (currency NOT IN ('CLP','COP') OR amount_minor % 100 = 0),
  CHECK (status <> 'confirmed' OR (confirmed_at IS NOT NULL AND receipt_file_id IS NOT NULL))
);
CREATE UNIQUE INDEX organization_commission_payment_reference
  ON organization_commission_payments(organization_id,currency,method,lower(trim(reference)))
  WHERE status IN ('reported','confirmed');
CREATE INDEX organization_commission_payments_account
  ON organization_commission_payments(organization_id,currency,status,paid_at DESC);

CREATE TABLE organization_commission_payment_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  payment_id UUID NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(30) NOT NULL CHECK (action IN ('reported','receipt_attached','confirmed','rejected','reversed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (payment_id,organization_id) REFERENCES organization_commission_payments(id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX organization_commission_history_payment
  ON organization_commission_payment_history(organization_id,payment_id,occurred_at);

ALTER TABLE organization_commission_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_commission_payments FORCE ROW LEVEL SECURITY;
CREATE POLICY commission_payments_tenant ON organization_commission_payments
  USING (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
  WITH CHECK (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
ALTER TABLE organization_commission_payment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_commission_payment_history FORCE ROW LEVEL SECURITY;
CREATE POLICY commission_payment_history_tenant ON organization_commission_payment_history
  USING (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1')
  WITH CHECK (organization_id=NULLIF(current_setting('app.current_org_id',TRUE),'')::uuid OR current_setting('app.is_superadmin',TRUE)='1');
