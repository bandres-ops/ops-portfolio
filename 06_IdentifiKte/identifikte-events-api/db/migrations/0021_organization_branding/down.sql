DROP INDEX IF EXISTS idx_organizations_custom_domain;

ALTER TABLE organizations 
DROP COLUMN IF EXISTS custom_domain,
DROP COLUMN IF EXISTS brand_color,
DROP COLUMN IF EXISTS logo_url,
DROP COLUMN IF EXISTS social_links;
