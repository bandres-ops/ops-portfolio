-- Migration 0042: DB Optimization Audit 
-- Resolves high-concurrency bottleneck, adds GIN indexes, and compresses B-Tree indexes.

-- 1. Add GIN index for JSONB dynamic forms
CREATE INDEX IF NOT EXISTS idx_registrations_additional_data ON registrations_base USING GIN (additional_data);

-- 2. Optimize existing B-Tree indexes to Partial Indexes (excluding soft deletes)
-- events_base
DROP INDEX IF EXISTS idx_events_admin_id;
DROP INDEX IF EXISTS idx_events_status;
DROP INDEX IF EXISTS idx_events_start_date;
DROP INDEX IF EXISTS idx_events_deleted_at;

CREATE INDEX IF NOT EXISTS idx_events_admin_id ON events_base(admin_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_events_status ON events_base(status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_events_start_date ON events_base(start_date) WHERE deleted_at IS NULL;

-- registrations_base
DROP INDEX IF EXISTS idx_registrations_event_id;
DROP INDEX IF EXISTS idx_registrations_email;
DROP INDEX IF EXISTS idx_registrations_payment_status;
DROP INDEX IF EXISTS idx_registrations_checked_in;
DROP INDEX IF EXISTS idx_registrations_deleted_at;
DROP INDEX IF EXISTS idx_registrations_base_event_id_email;
DROP INDEX IF EXISTS idx_registrations_base_event_created_at;
DROP INDEX IF EXISTS idx_registrations_base_event_id_qr_code;

CREATE INDEX IF NOT EXISTS idx_registrations_event_id ON registrations_base(event_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registrations_email ON registrations_base(email) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registrations_payment_status ON registrations_base(payment_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registrations_checked_in ON registrations_base(checked_in) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_id_email ON registrations_base (event_id, email) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_created_at ON registrations_base(event_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_id_qr_code ON registrations_base(event_id, qr_code) WHERE deleted_at IS NULL;

-- 3. Rewrite capacity trigger to use Atomic Updates (eliminating SELECT FOR UPDATE hot row)
CREATE OR REPLACE FUNCTION update_event_occupied_spots()
RETURNS TRIGGER AS $$
DECLARE
    v_updated_id UUID;
    v_capacity INT;
BEGIN
    IF (TG_OP = 'INSERT') THEN
        IF (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL) THEN
            -- Atomic update with capacity check to avoid SELECT FOR UPDATE
            UPDATE events_base 
            SET occupied_spots = occupied_spots + 1 
            WHERE id = NEW.event_id 
              AND (COALESCE(NULLIF(settings->>'capacity', '')::int, 0) = 0 OR occupied_spots < COALESCE(NULLIF(settings->>'capacity', '')::int, 0))
            RETURNING id INTO v_updated_id;

            IF v_updated_id IS NULL THEN
                -- If no row was updated, it means capacity was reached. We check capacity just to throw the correct error.
                SELECT COALESCE(NULLIF(settings->>'capacity', '')::int, 0) INTO v_capacity FROM events_base WHERE id = NEW.event_id;
                IF v_capacity > 0 THEN
                    RAISE EXCEPTION 'SOLD_OUT_TRIGGER' USING ERRCODE = 'P0001';
                END IF;
                -- Fallback if not sold out but updated failed for some reason
                UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
            END IF;
        END IF;
    ELSIF (TG_OP = 'UPDATE') THEN
        -- Check if it transitions to a valid occupied spot
        IF ((OLD.payment_status NOT IN ('pending', 'paid') OR OLD.deleted_at IS NOT NULL) AND 
            (NEW.payment_status IN ('pending', 'paid') AND NEW.deleted_at IS NULL)) THEN
            
            UPDATE events_base 
            SET occupied_spots = occupied_spots + 1 
            WHERE id = NEW.event_id 
              AND (COALESCE(NULLIF(settings->>'capacity', '')::int, 0) = 0 OR occupied_spots < COALESCE(NULLIF(settings->>'capacity', '')::int, 0))
            RETURNING id INTO v_updated_id;

            IF v_updated_id IS NULL THEN
                SELECT COALESCE(NULLIF(settings->>'capacity', '')::int, 0) INTO v_capacity FROM events_base WHERE id = NEW.event_id;
                IF v_capacity > 0 THEN
                    RAISE EXCEPTION 'SOLD_OUT_TRIGGER' USING ERRCODE = 'P0001';
                END IF;
                UPDATE events_base SET occupied_spots = occupied_spots + 1 WHERE id = NEW.event_id;
            END IF;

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
