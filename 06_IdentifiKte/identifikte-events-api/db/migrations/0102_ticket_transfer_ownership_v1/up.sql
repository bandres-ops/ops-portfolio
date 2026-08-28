ALTER TABLE registrations_base
  ADD COLUMN IF NOT EXISTS original_purchaser_email VARCHAR(255);

-- Preserve the original purchaser when the historical transfer record makes
-- it unambiguous. Registrations with multiple accepted transfers are left
-- NULL instead of silently guessing.
UPDATE registrations_base r
SET original_purchaser_email = LOWER(TRIM(r.email))
WHERE r.original_purchaser_email IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM ticket_transfers t
    WHERE t.ticket_id = r.id
      AND t.status = 'accepted'
  );

WITH accepted_transfers AS (
  SELECT
    ticket_id,
    COUNT(*) AS accepted_count,
    (ARRAY_AGG(LOWER(TRIM(from_email)) ORDER BY created_at ASC, id ASC))[1] AS first_from_email
  FROM ticket_transfers
  WHERE status = 'accepted'
  GROUP BY ticket_id
)
UPDATE registrations_base r
SET original_purchaser_email = accepted.first_from_email
FROM accepted_transfers accepted
WHERE r.id = accepted.ticket_id
  AND r.original_purchaser_email IS NULL
  AND accepted.accepted_count = 1;

CREATE OR REPLACE FUNCTION initialize_registration_original_purchaser_email()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.original_purchaser_email IS NULL THEN
    NEW.original_purchaser_email = LOWER(TRIM(NEW.email));
  ELSIF TG_OP = 'UPDATE' AND OLD.original_purchaser_email IS NOT NULL THEN
    NEW.original_purchaser_email = OLD.original_purchaser_email;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS registrations_original_purchaser_email ON registrations_base;
CREATE TRIGGER registrations_original_purchaser_email
  BEFORE INSERT OR UPDATE ON registrations_base
  FOR EACH ROW
  EXECUTE FUNCTION initialize_registration_original_purchaser_email();

CREATE INDEX IF NOT EXISTS idx_registrations_base_event_original_purchaser_email
  ON registrations_base (event_id, original_purchaser_email)
  WHERE deleted_at IS NULL;
