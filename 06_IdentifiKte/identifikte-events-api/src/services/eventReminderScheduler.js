const db = require('../config/database');
const { queueEventReminderEmail } = require('./eventReminderEmail');
const { logger } = require('../config/logger');

const scheduleReminders = async () => {
  try {
    // We want to find active registrations for events starting in approx 24h, and approx 2h.
    // To be safe and catch them if the scheduler runs every 5 minutes, we look for events 
    // where start_date is between (NOW + 23.5h) and (NOW + 24.5h).
    
    // 24 Hour query
    const result24h = await db.query(`
      SELECT r.id as registration_id, r.email, r.full_name, e.name as event_name, 
             e.start_date, e.end_date, e.location
      FROM registrations r
      JOIN events e ON r.event_id = e.id
      WHERE r.payment_status = 'paid' AND r.checked_in = false
      AND e.start_date BETWEEN NOW() + interval '23.5 hours' AND NOW() + interval '24.5 hours'
    `);

    // 2 Hour query
    const result2h = await db.query(`
      SELECT r.id as registration_id, r.email, r.full_name, e.name as event_name, 
             e.start_date, e.end_date, e.location
      FROM registrations r
      JOIN events e ON r.event_id = e.id
      WHERE r.payment_status = 'paid' AND r.checked_in = false
      AND e.start_date BETWEEN NOW() + interval '1.5 hours' AND NOW() + interval '2.5 hours'
    `);

    const processRegistrations = async (rows, reminderType) => {
      for (const row of rows) {
        // Check if job already exists
        const existsResult = await db.query(`
          SELECT id FROM email_jobs 
          WHERE job_type = 'event_reminder' 
          AND payload->>'registrationId' = $1 
          AND payload->>'reminderType' = $2
          LIMIT 1
        `, [row.registration_id, reminderType]);

        if (existsResult.rows.length === 0) {
          await queueEventReminderEmail({
            client: db,
            recipientEmail: row.email,
            eventName: row.event_name,
            startDate: row.start_date,
            endDate: row.end_date,
            location: row.location,
            reminderType: reminderType,
            registrationId: row.registration_id,
          });
          logger.info({ registrationId: row.registration_id, reminderType }, 'Enqueued event reminder');
        }
      }
    };

    if (result24h.rows.length > 0) {
      await processRegistrations(result24h.rows, '24h');
    }
    
    if (result2h.rows.length > 0) {
      await processRegistrations(result2h.rows, '2h');
    }

  } catch (error) {
    logger.error({ err: error }, 'Error running event reminder scheduler');
  }
};

module.exports = { scheduleReminders };
