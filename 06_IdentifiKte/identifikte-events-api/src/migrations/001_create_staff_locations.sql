-- Migration: 001_create_staff_locations
-- Creates the staff_locations table to persist GPS pings from staff members.
--
-- Design decisions:
--   · staff_id FK → staff(id) on delete cascade: when staff is removed, its
--     location history is also removed.
--   · event_id is denormalized for fast range queries by event without joins.
--   · accuracy (meters) is nullable; mobile devices may omit it.
--   · retention policy: kept intentionally simple. Rows should be pruned by a
--     scheduled job or TTL extension in production (e.g. pg_partman).
--   · Composite index on (event_id, timestamp DESC) optimises the live-map
--     query that fetches the last known position of every staff member.

BEGIN;

CREATE TABLE IF NOT EXISTS staff_locations (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id    UUID        NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  event_id    UUID        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  latitude    DOUBLE PRECISION NOT NULL
              CHECK (latitude  BETWEEN -90  AND 90),
  longitude   DOUBLE PRECISION NOT NULL
              CHECK (longitude BETWEEN -180 AND 180),
  accuracy    REAL        CHECK (accuracy > 0),
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fast lookup: most-recent ping for each staff member within an event
CREATE INDEX IF NOT EXISTS idx_staff_locations_event_time
  ON staff_locations (event_id, timestamp DESC);

-- Fast lookup: all pings from a specific staff member
CREATE INDEX IF NOT EXISTS idx_staff_locations_staff
  ON staff_locations (staff_id, timestamp DESC);

COMMIT;
