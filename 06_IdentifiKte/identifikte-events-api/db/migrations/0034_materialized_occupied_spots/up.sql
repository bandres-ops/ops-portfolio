-- Create materialized column for occupied spots
ALTER TABLE events_base ADD COLUMN IF NOT EXISTS occupied_spots INT NOT NULL DEFAULT 0;

-- Recreate view to include the new column
CREATE OR REPLACE VIEW events AS SELECT * FROM events_base WHERE deleted_at IS NULL;

-- Backfill existing counts
UPDATE events_base e
SET occupied_spots = (
    SELECT COUNT(id) 
    FROM registrations_base 
    WHERE event_id = e.id AND payment_status IN ('pending', 'paid') AND deleted_at IS NULL
);

-- Create trigger function
CREATE OR REPLACE FUNCTION update_event_occupied_spots()
RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'INSERT') THEN
        IF (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL) THEN
            UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
        END IF;
    ELSIF (TG_OP = 'UPDATE') THEN
        -- Check if it transitions to a valid occupied spot
        IF ((OLD.payment_status NOT IN ('pending', 'paid') OR OLD.deleted_at IS NOT NULL) AND 
            (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL)) THEN
            UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
        -- Check if it transitions out of a valid occupied spot
        ELSIF ((OLD.payment_status IN ('pending', 'paid') AND OLD.deleted_at IS NULL) AND 
               (NEW.payment_status NOT IN ('pending', 'paid') OR NEW.deleted_at IS NOT NULL)) THEN
            UPDATE events_base SET occupied_spots = occupied_spots - 1 WHERE id = NEW.event_id;
        END IF;
    ELSIF (TG_OP = 'DELETE') THEN
        IF (OLD.payment_status IN ('pending', 'paid') AND OLD.deleted_at IS NULL) THEN
            UPDATE events_base SET occupied_spots = occupied_spots - 1 WHERE id = OLD.event_id;
        END IF;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Create trigger on registrations_base
DROP TRIGGER IF EXISTS trg_update_event_occupied_spots ON registrations_base;
CREATE TRIGGER trg_update_event_occupied_spots
AFTER INSERT OR UPDATE OF payment_status, deleted_at OR DELETE
ON registrations_base
FOR EACH ROW
EXECUTE FUNCTION update_event_occupied_spots();
