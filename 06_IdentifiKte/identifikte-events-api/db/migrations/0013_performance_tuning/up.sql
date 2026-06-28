-- Índice para FK de scans, previniendo full table scans en deletes de registrations
CREATE INDEX idx_scans_registration_id ON scans (registration_id);

-- Índice para FK de events_base, previniendo full table scans en queries por superadmin
CREATE INDEX idx_events_base_superadmin_id ON events_base (superadmin_id);

-- Índice compuesto para búsqueda súper rápida de escáner
CREATE INDEX idx_registrations_event_id_qr_code ON registrations (event_id, qr_code);

-- Índice compuesto para idempotencia y checkout rápido (evitando contención y secuencias en ON CONFLICT si existiera)
CREATE INDEX idx_registrations_event_id_email ON registrations (event_id, email);
