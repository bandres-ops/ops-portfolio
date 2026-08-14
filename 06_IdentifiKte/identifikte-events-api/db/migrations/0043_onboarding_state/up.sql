ALTER TABLE users
ADD COLUMN IF NOT EXISTS onboarding_started_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS onboarding_current_step INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS onboarding_completed_steps JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS onboarding_dismissed BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS onboarding_dont_show_again BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS onboarding_last_seen_version VARCHAR(50);
