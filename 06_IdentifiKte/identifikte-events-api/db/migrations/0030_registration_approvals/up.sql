ALTER TABLE registrations_base
ADD COLUMN approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
ADD COLUMN approved_at TIMESTAMP;

CREATE OR REPLACE VIEW registrations AS
SELECT 
    id, event_id, full_name, email, phone, ticket_type, ticket_price, 
    payment_status, payment_id, qr_code, qr_image_url, checked_in, checked_in_at, 
    additional_data, notes, created_at, updated_at, paid_at, deleted_at, 
    organization_id, approved_by, approved_at
FROM registrations_base
WHERE deleted_at IS NULL;
