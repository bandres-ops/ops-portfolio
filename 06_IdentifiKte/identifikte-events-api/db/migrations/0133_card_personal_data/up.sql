ALTER TABLE organization_participant_profiles ADD COLUMN card_data JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(card_data)='object');
COMMENT ON COLUMN organization_participant_profiles.card_data IS 'Administrator corrections for printed card fields; QR credentials are stored separately.';
