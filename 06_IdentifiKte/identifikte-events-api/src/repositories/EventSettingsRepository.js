const getCheckpoints = async (db, eventId) => {
  const result = await db.query(
    `SELECT COALESCE(settings->'checkpoints', '[]'::jsonb) AS checkpoints
     FROM events WHERE id = $1`,
    [eventId]
  );
  return result.rows[0] || null;
};

const updateCheckpoints = async (db, eventId, checkpoints) => {
  const result = await db.query(
    `UPDATE events
     SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{checkpoints}', $1::jsonb),
         updated_at = NOW()
     WHERE id = $2
     RETURNING settings->'checkpoints' AS checkpoints`,
    [JSON.stringify(checkpoints), eventId]
  );
  return result.rows[0] || null;
};

const getSettings = async (db, eventId) => {
  const result = await db.query(
    `SELECT id, name, slug, status, registration_mode, start_date, end_date,
            COALESCE(settings, '{}'::jsonb) AS settings
     FROM events WHERE id = $1`,
    [eventId]
  );
  return result.rows[0] || null;
};

const getEvent = async (db, eventId) => {
  const result = await db.query('SELECT * FROM events WHERE id = $1', [eventId]);
  return result.rows[0] || null;
};

const updateSettings = async (db, eventId, settings) => {
  const result = await db.query(
    `UPDATE events
     SET settings = COALESCE(settings, '{}'::jsonb) || $1::jsonb, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [JSON.stringify(settings), eventId]
  );
  return result.rows[0] || null;
};

module.exports = {
  getCheckpoints,
  updateCheckpoints,
  getSettings,
  getEvent,
  updateSettings,
};
