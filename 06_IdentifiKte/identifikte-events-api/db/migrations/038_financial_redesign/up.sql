-- Add new financial snapshot columns
ALTER TABLE registrations_base 
ADD COLUMN IF NOT EXISTS currency VARCHAR(10) DEFAULT 'ARS',
ADD COLUMN IF NOT EXISTS base_amount DECIMAL(10, 2),
ADD COLUMN IF NOT EXISTS identifikte_fee_amount DECIMAL(10, 2),
ADD COLUMN IF NOT EXISTS buyer_total DECIMAL(10, 2),
ADD COLUMN IF NOT EXISTS payment_provider VARCHAR(50) DEFAULT 'mercadopago',
ADD COLUMN IF NOT EXISTS provider_payment_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS provider_preference_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS payment_approved_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS money_release_date TIMESTAMP,
ADD COLUMN IF NOT EXISTS settlement_status VARCHAR(50),
ADD COLUMN IF NOT EXISTS processor_fee DECIMAL(10, 2);

-- Migrate existing data (assuming old ticket_price is the buyer_total, and we calculate base_amount retroactively)
-- This ensures historical metrics stay mathematically sound even if the model was mixed before.
UPDATE registrations_base
SET 
  currency = 'ARS',
  payment_provider = CASE WHEN ticket_price > 0 THEN 'mercadopago' ELSE 'manual' END,
  buyer_total = ticket_price,
  -- Retroactive calculation: if buyer_total = base + base * fee%, then base = buyer_total / (1 + fee%)
  base_amount = ROUND((ticket_price / (1 + (COALESCE(identifikte_fee_percent, 8.0) / 100)))::numeric, 2),
  identifikte_fee_amount = ticket_price - ROUND((ticket_price / (1 + (COALESCE(identifikte_fee_percent, 8.0) / 100)))::numeric, 2),
  provider_payment_id = payment_id,
  payment_approved_at = paid_at
WHERE buyer_total IS NULL AND ticket_price IS NOT NULL;

-- Recreate the view to expose the new columns
CREATE OR REPLACE VIEW registrations AS
  SELECT 
    id, event_id, full_name, email, phone, ticket_type, ticket_price, 
    payment_id, payment_status, additional_data, notes, created_at, updated_at, paid_at, deleted_at, 
    organization_id, qr_code, qr_image_url, identifikte_fee_percent,
    currency, base_amount, identifikte_fee_amount, buyer_total,
    payment_provider, provider_payment_id, provider_preference_id,
    payment_approved_at, money_release_date, settlement_status, processor_fee
  FROM registrations_base 
  WHERE deleted_at IS NULL;
