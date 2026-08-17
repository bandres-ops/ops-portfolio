-- 004_add_identifikte_fee_percent.sql
-- Añade la columna de comisión a la tabla de inscripciones
ALTER TABLE registrations_base ADD COLUMN IF NOT EXISTS identifikte_fee_percent NUMERIC(5,2) DEFAULT 8.0;

-- Recrear la vista registrations para incluir la nueva columna
CREATE OR REPLACE VIEW registrations AS
  SELECT 
    id, event_id, full_name, email, phone, ticket_type, ticket_price, 
    payment_id, payment_status, additional_data, notes, created_at, updated_at, paid_at, deleted_at, 
    organization_id, qr_code, qr_image_url, identifikte_fee_percent
  FROM registrations_base 
  WHERE deleted_at IS NULL;

-- Parche retroactivo: Actualizar todas las filas existentes basándose en el plan actual de la organización
UPDATE registrations_base rb
SET identifikte_fee_percent = COALESCE(
  (
    SELECT (p.limits->>'marketplace_fee_percent')::numeric 
    FROM organizations o 
    JOIN plans p ON o.active_plan_id = p.id 
    WHERE o.id = rb.organization_id
  ), 8.0
)
WHERE rb.identifikte_fee_percent = 8.0 OR rb.identifikte_fee_percent IS NULL;
