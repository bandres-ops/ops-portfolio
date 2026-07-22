const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');

const ensureGuestAccount = async (client, email, fullName) => {
  const result = await client.query('SELECT id FROM attendees WHERE email = $1', [email.toLowerCase().trim()]);
  if (result.rows.length === 0) {
    const salt = await bcrypt.genSalt(10);
    const randomPassword = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), salt);
    await client.query(
      'INSERT INTO attendees (email, full_name, password_hash) VALUES ($1, $2, $3)',
      [email.toLowerCase().trim(), fullName, randomPassword]
    );
  }
};

const loadLockedEventWithCapacity = async (client, slug) => {
  const eventResult = await client.query(
    `
      SELECT
        e.id,
        e.name,
        e.slug,
        e.description,
        e.start_date,
        e.end_date,
        e.location,
        e.settings,
        e.registration_form_schema,
        e.status,
        e.organization_id,
        COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) AS capacity,
        COALESCE(NULLIF(e.settings->>'price', '')::numeric, 0) AS price
      FROM events e
      WHERE e.slug = $1
        AND e.status IN ('active', 'finished')
      FOR UPDATE
    `,
    [slug]
  );

  if (eventResult.rows.length === 0) {
    throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  }

  const event = eventResult.rows[0];

  if (event.status === 'finished') {
    throw new AppError('Este evento ya finalizo', 410, 'EVENT_FINISHED');
  }

  const occupancyResult = await client.query(
    `
      SELECT COUNT(*) AS occupied_spots
      FROM registrations
      WHERE event_id = $1
        AND payment_status IN ('pending', 'paid')
    `,
    [event.id]
  );

  return {
    ...event,
    occupied_spots: occupancyResult.rows[0]?.occupied_spots || 0,
  };
};

const getConsumedOptions = async (client, eventId) => {
  const result = await client.query(
    `SELECT additional_data 
     FROM registrations 
     WHERE event_id = $1 
       AND payment_status NOT IN ('failed', 'rejected', 'cancelled', 'refunded', 'charged_back')`,
    [eventId]
  );
  
  const consumed = {};
  
  for (const row of result.rows) {
    const data = row.additional_data || {};
    for (const [key, val] of Object.entries(data)) {
      if (val === undefined || val === null || val === '') continue;
      
      if (!consumed[key]) consumed[key] = {};
      
      // If it's a checkbox (boolean)
      if (typeof val === 'boolean' || val === 'true') {
        consumed[key].count = (consumed[key].count || 0) + 1;
      } 
      // If it's a select/radio (string)
      else if (typeof val === 'string' && val.trim() !== '') {
        const optionVal = val.trim();
        consumed[key][optionVal] = (consumed[key][optionVal] || 0) + 1;
      }
    }
  }
  
  return consumed;
};

module.exports = {
  ensureGuestAccount,
  loadLockedEventWithCapacity,
  getConsumedOptions
};
