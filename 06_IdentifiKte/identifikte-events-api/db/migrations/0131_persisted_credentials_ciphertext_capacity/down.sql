DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM billing_details
    WHERE char_length(mp_access_token) > 255 OR char_length(mp_refresh_token) > 255
  ) THEN
    RAISE EXCEPTION 'Cannot restore VARCHAR(255): encrypted Mercado Pago credentials exceed 255 characters';
  END IF;
END $$;

ALTER TABLE billing_details
  ALTER COLUMN mp_access_token TYPE VARCHAR(255),
  ALTER COLUMN mp_refresh_token TYPE VARCHAR(255);
