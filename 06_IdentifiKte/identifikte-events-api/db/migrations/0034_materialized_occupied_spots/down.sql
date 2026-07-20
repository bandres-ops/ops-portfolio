DROP TRIGGER IF EXISTS trg_update_event_occupied_spots ON registrations_base;
DROP FUNCTION IF EXISTS update_event_occupied_spots();
ALTER TABLE events DROP COLUMN IF EXISTS occupied_spots;
