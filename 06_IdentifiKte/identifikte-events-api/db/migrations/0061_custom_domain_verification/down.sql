DROP INDEX IF EXISTS idx_organizations_custom_domain_normalized;
ALTER TABLE organizations
  DROP CONSTRAINT IF EXISTS organizations_custom_domain_status_check,
  DROP COLUMN IF EXISTS custom_domain_verified_at,
  DROP COLUMN IF EXISTS custom_domain_verification_token,
  DROP COLUMN IF EXISTS custom_domain_status;
