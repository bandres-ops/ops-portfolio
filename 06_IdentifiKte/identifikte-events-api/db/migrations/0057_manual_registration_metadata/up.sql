ALTER TABLE registrations_base
  ADD COLUMN IF NOT EXISTS identifikte_fee_percent NUMERIC(5,2) DEFAULT 8.0,
  ADD COLUMN IF NOT EXISTS currency VARCHAR(10) DEFAULT 'ARS',
  ADD COLUMN IF NOT EXISTS base_amount NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS identifikte_fee_amount NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS buyer_total NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS payment_provider VARCHAR(50) DEFAULT 'mercadopago',
  ADD COLUMN IF NOT EXISTS provider_payment_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS provider_preference_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS payment_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS money_release_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS settlement_status VARCHAR(50),
  ADD COLUMN IF NOT EXISTS processor_fee NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS registration_source VARCHAR(40),
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40),
  ADD COLUMN IF NOT EXISTS manual_reason VARCHAR(40),
  ADD COLUMN IF NOT EXISTS manual_created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manual_created_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'registrations_registration_source_check') THEN
    ALTER TABLE registrations_base ADD CONSTRAINT registrations_registration_source_check
      CHECK (registration_source IS NULL OR registration_source IN ('provider', 'manual', 'complimentary'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'registrations_payment_method_check') THEN
    ALTER TABLE registrations_base ADD CONSTRAINT registrations_payment_method_check
      CHECK (payment_method IS NULL OR payment_method IN ('mercadopago', 'cash', 'bank_transfer', 'complimentary', 'press', 'invitation', 'other'));
  END IF;
END $$;

CREATE OR REPLACE VIEW registrations AS
SELECT
  id, event_id, full_name, email, phone, ticket_type, ticket_price,
  payment_status, payment_id, qr_code, qr_image_url, checked_in, checked_in_at,
  additional_data, notes, created_at, updated_at, paid_at, deleted_at,
  organization_id, approved_by, approved_at, identifikte_fee_percent,
  currency, base_amount, identifikte_fee_amount, buyer_total,
  payment_provider, provider_payment_id, provider_preference_id,
  payment_approved_at, money_release_date, settlement_status, processor_fee,
  registration_source, payment_method, manual_reason, manual_created_by, manual_created_at
FROM registrations_base
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_registrations_manual_source
  ON registrations_base(event_id, registration_source, payment_method);
