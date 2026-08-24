-- Revert view
CREATE OR REPLACE VIEW registrations AS
  SELECT 
    id, event_id, full_name, email, phone, ticket_type, ticket_price, 
    payment_id, payment_status, additional_data, notes, created_at, updated_at, paid_at, deleted_at, 
    organization_id, qr_code, qr_image_url, identifikte_fee_percent
  FROM registrations_base 
  WHERE deleted_at IS NULL;

-- Remove columns
ALTER TABLE registrations_base 
DROP COLUMN IF EXISTS currency,
DROP COLUMN IF EXISTS base_amount,
DROP COLUMN IF EXISTS identifikte_fee_amount,
DROP COLUMN IF EXISTS buyer_total,
DROP COLUMN IF EXISTS payment_provider,
DROP COLUMN IF EXISTS provider_payment_id,
DROP COLUMN IF EXISTS provider_preference_id,
DROP COLUMN IF EXISTS payment_approved_at,
DROP COLUMN IF EXISTS money_release_date,
DROP COLUMN IF EXISTS settlement_status,
DROP COLUMN IF EXISTS processor_fee;
