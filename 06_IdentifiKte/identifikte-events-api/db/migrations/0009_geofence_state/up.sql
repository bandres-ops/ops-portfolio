CREATE TABLE staff_geofence_status (
    staff_id UUID REFERENCES staff(id) ON DELETE CASCADE,
    event_id UUID REFERENCES events_base(id) ON DELETE CASCADE,
    checkpoint_id TEXT NOT NULL,
    is_inside BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (staff_id, event_id, checkpoint_id)
);

CREATE INDEX idx_staff_geofence_status_event ON staff_geofence_status(event_id);
