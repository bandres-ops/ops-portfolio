-- Rename tables to base tables
ALTER TABLE events RENAME TO events_base;
ALTER TABLE registrations RENAME TO registrations_base;

-- Add deleted_at columns
ALTER TABLE events_base ADD COLUMN deleted_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_events_deleted_at ON events_base(deleted_at);

ALTER TABLE registrations_base ADD COLUMN deleted_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_registrations_deleted_at ON registrations_base(deleted_at);

-- Create updatable views that replace the original tables
CREATE VIEW events AS 
SELECT * FROM events_base WHERE deleted_at IS NULL;

CREATE VIEW registrations AS 
SELECT * FROM registrations_base WHERE deleted_at IS NULL;

-- Ensure that INSERTs into views get default values correctly by setting column defaults on views if needed,
-- but postgres automatically routes inserts to the underlying table.
