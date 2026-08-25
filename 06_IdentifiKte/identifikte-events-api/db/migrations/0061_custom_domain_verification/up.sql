-- Custom domains are preserved, but legacy values are not trusted until
-- ownership is verified through the DNS TXT challenge flow.
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS custom_domain_status VARCHAR(32) NOT NULL DEFAULT 'DISABLED',
  ADD COLUMN IF NOT EXISTS custom_domain_verification_token TEXT,
  ADD COLUMN IF NOT EXISTS custom_domain_verified_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'organizations_custom_domain_status_check'
  ) THEN
    ALTER TABLE organizations
      ADD CONSTRAINT organizations_custom_domain_status_check
      CHECK (custom_domain_status IN ('DISABLED', 'PENDING', 'VERIFIED', 'ACTIVE', 'FAILED'));
  END IF;
END $$;

-- Existing domains remain stored but require a fresh ownership verification.
UPDATE organizations
SET custom_domain_status = 'PENDING'
WHERE custom_domain IS NOT NULL
  AND NULLIF(TRIM(custom_domain), '') IS NOT NULL
  AND custom_domain_status = 'DISABLED';

-- Fail the migration if historical case-variant duplicates exist; never pick
-- an arbitrary organization as the winner of a domain claim.
DO $$
BEGIN
  IF EXISTS (
    SELECT LOWER(custom_domain)
    FROM organizations
    WHERE custom_domain IS NOT NULL
    GROUP BY LOWER(custom_domain)
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate normalized custom domains require manual review before 0061';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_custom_domain_normalized
  ON organizations (LOWER(custom_domain))
  WHERE custom_domain IS NOT NULL;
