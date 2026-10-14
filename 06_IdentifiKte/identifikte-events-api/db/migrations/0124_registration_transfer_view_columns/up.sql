CREATE OR REPLACE VIEW registrations AS
SELECT
  id, event_id, full_name, email, phone, ticket_type, ticket_price,
  payment_status, payment_id, qr_code, qr_image_url, checked_in, checked_in_at,
  additional_data, notes, created_at, updated_at, paid_at, deleted_at,
  organization_id, approved_by, approved_at, identifikte_fee_percent,
  currency, base_amount, identifikte_fee_amount, buyer_total,
  payment_provider, provider_payment_id, provider_preference_id,
  payment_approved_at, money_release_date, settlement_status, processor_fee,
  registration_source, payment_method, manual_reason, manual_created_by, manual_created_at,
  participant_profile_id,
  original_purchaser_email, qr_generation, transfer_data_history, holder_profile_status
FROM registrations_base
WHERE deleted_at IS NULL;
