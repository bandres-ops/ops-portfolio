-- Drop views
DROP VIEW IF EXISTS registrations;
DROP VIEW IF EXISTS events;

-- Drop deleted_at columns
ALTER TABLE registrations_base DROP COLUMN deleted_at;
ALTER TABLE events_base DROP COLUMN deleted_at;

-- Rename tables back
ALTER TABLE registrations_base RENAME TO registrations;
ALTER TABLE events_base RENAME TO events;
