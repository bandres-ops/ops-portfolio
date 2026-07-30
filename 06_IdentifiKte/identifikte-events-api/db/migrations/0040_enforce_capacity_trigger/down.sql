CREATE OR REPLACE FUNCTION update_event_occupied_spots()
RETURNS TRIGGER AS $}
BEGIN
    IF (TG_OP = 'INSERT') THEN
        IF (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL) THEN
            UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
        END IF;
    ELSIF (TG_OP = 'UPDATE') THEN
        IF ((OLD.payment_status NOT IN ('pending', 'paid') OR OLD.deleted_at IS NOT NULL) AND 
            (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL)) THEN
            UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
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
$} LANGUAGE plpgsql;
