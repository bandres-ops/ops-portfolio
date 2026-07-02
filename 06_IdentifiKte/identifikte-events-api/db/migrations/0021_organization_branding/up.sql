-- Add branding and custom domain columns to organizations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255) UNIQUE,
ADD COLUMN IF NOT EXISTS brand_color VARCHAR(50) DEFAULT '#000000',
ADD COLUMN IF NOT EXISTS logo_url VARCHAR(2048),
ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '{}'::jsonb;

-- Create an index for faster lookups by custom_domain (essential for the frontend proxy)
CREATE INDEX IF NOT EXISTS idx_organizations_custom_domain ON organizations(custom_domain);
