DO $$
DECLARE
  existing_type TEXT;
  existing_typmod INTEGER;
  existing_default TEXT;
  existing_type_length INTEGER;
BEGIN
  SELECT type_info.typname, attribute.atttypmod, pg_get_expr(default_value.adbin, default_value.adrelid)
    INTO existing_type, existing_typmod, existing_default
    FROM pg_attribute attribute
    JOIN pg_class relation ON relation.oid = attribute.attrelid
    JOIN pg_namespace schema_info ON schema_info.oid = relation.relnamespace
    JOIN pg_type type_info ON type_info.oid = attribute.atttypid
    LEFT JOIN pg_attrdef default_value
      ON default_value.adrelid = relation.oid AND default_value.adnum = attribute.attnum
   WHERE schema_info.nspname = current_schema()
     AND relation.relname = 'organizations'
     AND attribute.attname = 'currency'
     AND attribute.attnum > 0
     AND NOT attribute.attisdropped;

  IF NOT FOUND THEN
    ALTER TABLE organizations
      ADD COLUMN currency VARCHAR(3) NOT NULL DEFAULT 'ARS';
    RETURN;
  END IF;

  IF existing_type <> 'varchar' THEN
    RAISE EXCEPTION
      'Cannot apply 0114_organization_currency_v1: organizations.currency must be VARCHAR, found %',
      existing_type;
  END IF;

  IF existing_typmod <> -1 THEN
    existing_type_length := existing_typmod - 4;
    IF existing_type_length < 3 THEN
      RAISE EXCEPTION
        'Cannot apply 0114_organization_currency_v1: organizations.currency has incompatible VARCHAR(%)',
        existing_type_length;
    END IF;
  END IF;

  IF existing_default IS NOT NULL
     AND existing_default !~ '^\(?''ARS''::character varying(\([0-9]+\))?\)?$' THEN
    RAISE EXCEPTION
      'Cannot apply 0114_organization_currency_v1: organizations.currency has incompatible default %',
      existing_default;
  END IF;

  IF EXISTS (
    SELECT 1 FROM organizations WHERE currency IS NOT NULL AND char_length(currency) > 3
  ) THEN
    RAISE EXCEPTION
      'Cannot apply 0114_organization_currency_v1: organizations.currency contains values longer than 3 characters';
  END IF;

  -- Preserve every configured non-NULL value. Only legacy NULLs receive the
  -- product default before the column is made NOT NULL.
  UPDATE organizations SET currency = 'ARS' WHERE currency IS NULL;
  ALTER TABLE organizations ALTER COLUMN currency TYPE VARCHAR(3) USING currency::VARCHAR(3);
  ALTER TABLE organizations ALTER COLUMN currency SET DEFAULT 'ARS';
  ALTER TABLE organizations ALTER COLUMN currency SET NOT NULL;
END;
$$;
