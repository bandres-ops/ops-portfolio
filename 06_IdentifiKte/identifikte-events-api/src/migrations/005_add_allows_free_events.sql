-- Migration: 005_add_allows_free_events
-- Updates existing plans and organization limits to explicitly add allows_free_events

BEGIN;

-- Update Starter plan to not allow free events
UPDATE plans
SET limits = jsonb_set(limits, '{allows_free_events}', 'false'::jsonb)
WHERE name = 'Starter';

-- Update Pro, Business, Enterprise to allow free events
UPDATE plans
SET limits = jsonb_set(limits, '{allows_free_events}', 'true'::jsonb)
WHERE name IN ('Pro', 'Business', 'Enterprise');

COMMIT;
