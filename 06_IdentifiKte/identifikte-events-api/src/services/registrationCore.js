const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');
const { assertEventRegistrationsOpen } = require('./eventCompletion');

const ensureGuestAccount = async (client, email, fullName) => {
  const normalizedEmail = email.toLowerCase().trim();
  const result = await client.query(
    'SELECT id, email, full_name FROM attendees WHERE email = $1 FOR UPDATE',
    [normalizedEmail]
  );
  if (result.rows.length === 0) {
    const salt = await bcrypt.genSalt(10);
    const randomPassword = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), salt);
    const created = await client.query(
      `INSERT INTO attendees (email, full_name, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
       RETURNING id, email, full_name`,
      [normalizedEmail, fullName, randomPassword]
    );
    return created.rows[0];
  }

  return result.rows[0];
};

const loadEventForCheckout = async (client, slug) => {
  const eventResult = await client.query(
    `
      SELECT
        e.id,
        e.name,
        e.slug,
        e.description,
        e.start_date AT TIME ZONE 'UTC' AS start_date,
        e.end_date AT TIME ZONE 'UTC' AS end_date,
        e.location,
        e.settings,
        e.registration_form_schema,
        e.registration_mode,
        e.status,
        e.organization_id,
        COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) AS capacity,
        COALESCE(NULLIF(e.settings->>'price', '')::numeric, 0) AS price,
        e.occupied_spots
      FROM events e
      WHERE e.slug = $1
        AND e.status IN ('active', 'finished')
      FOR UPDATE OF e
    `,
    [slug]
  );

  if (eventResult.rows.length === 0) {
    throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  }

  const event = eventResult.rows[0];

  assertEventRegistrationsOpen(event);

  return event;
};

const getConsumedOptions = async (client, eventId) => {
  const result = await client.query(
    `
      SELECT
        kv.key,
        kv.value,
        COUNT(*)::int as occurrences
      FROM registrations r,
      jsonb_each_text(r.additional_data) kv
      WHERE r.event_id = $1 
        AND r.payment_status NOT IN ('failed', 'rejected', 'cancelled', 'refunded', 'charged_back')
        AND kv.value IS NOT NULL 
        AND kv.value != ''
      GROUP BY kv.key, kv.value
    `,
    [eventId]
  );
  
  const consumed = {};
  
  for (const row of result.rows) {
    const { key, value, occurrences } = row;
    
    if (!consumed[key]) consumed[key] = {};
    
    // Checkboxes / Booleanos
    if (value === 'true') {
      consumed[key].count = (consumed[key].count || 0) + occurrences;
    } 
    // Selects / Radios / Strings
    else {
      const optionVal = value.trim();
      consumed[key][optionVal] = (consumed[key][optionVal] || 0) + occurrences;
    }
  }
  
  return consumed;
};

module.exports = {
  ensureGuestAccount,
  loadEventForCheckout,
  getConsumedOptions
};
